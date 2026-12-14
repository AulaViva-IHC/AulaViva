// ÚNICO punto de acceso a los datos de AulaViva.
//
// Todo vive en MySQL (base "aulaviva", tablas de db/00_schema.sql) y cada función hace consultas
// parametrizadas (con "?", nunca texto pegado) por el pool de src/lib/db.ts.
// Sin tabla todavía (quedan fuera de la base):
//   · qué avisos de Notificaciones ya leyó cada estudiante (en memoria: se pierde al reiniciar).

import { createHash, randomBytes, randomInt } from 'node:crypto';
import type { Pool, PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { db } from './db';
import { normalizarBusqueda } from './validacion';
import { idiomaInterfaz, tituloLocal } from './contexto';
import { t, type Idioma } from '../i18n';
import { claveEnunciado } from './validacion-curso';

/** Título localizado de un Curso ya cargado (usa sus campos qu / en). */
export function tituloDeCurso(c: { titulo: string; qu: { titulo: string | null } | null; en: { titulo: string | null } | null }) {
  return tituloLocal({ titulo: c.titulo, titulo_qu: c.qu?.titulo, titulo_en: c.en?.titulo });
}

// ─── Tipos base ────────────────────────────────────────────────────

export type Rol = 'estudiante' | 'admin';
export type Categoria = 'tecnologia' | 'diseno' | 'negocios' | 'habilidades-blandas';
export type Nivel = 'basico' | 'intermedio' | 'avanzado';
export type EtiquetaCurso = 'destacado' | 'nuevo' | null;
/** Icono de la portada del curso (Icono.astro). */
export type IconoCurso = 'pluma' | 'codigo' | 'grafico' | 'red' | 'chat' | 'chispa';

export interface Usuario {
  id: number;
  nombre: string;
  correo: string;
  passwordHash: string;
  rol: Rol;
  /** db/08: el administrador puede desactivar la cuenta (no entra hasta que la reactive). */
  activo: boolean;
  creadoEn: Date;
}

export interface Sesion {
  id: string; // hash del token de la cookie, nunca el token
  usuarioId: number;
  expiraEn: Date;
  creadoEn: Date;
}

export interface IntentoLogin {
  id: number;
  correo: string;
  ip: string;
  exito: boolean;
  creadoEn: Date;
}

// ─── Tipos de los cursos que crea el administrador ─────────────────

export interface ClaseNueva {
  /** Solo al editar: clases.id de una clase que ya existe (sin él, es nueva). */
  id?: number;
  titulo: string;
  duracionMin: number;
  /** ID del video de YouTube (11 caracteres), ya extraído del enlace. */
  video: string;
  documento: string | null;
}

export interface ModuloNuevo {
  /** Solo al editar: modulos.id de un módulo que ya existe. */
  id?: number;
  titulo: string;
  clases: ClaseNueva[];
}

export interface PreguntaNueva {
  /** Solo al editar: preguntas.id de una pregunta que ya existe. */
  id?: number;
  enunciado: string;
  opciones: string[]; // 4 opciones (A–D)
  correcta: number; // índice de la opción correcta
}

export interface CursoNuevo {
  titulo: string;
  descripcion: string;
  categoria: Categoria;
  nivel: Nivel;
  horas: number;
  imagen: string | null;
  modulos: ModuloNuevo[];
  evaluacion: { notaMinima: number; intentos: number; tiempoMin: number; preguntas: PreguntaNueva[] };
  instructor: string;
  requisitos: string;
  fechaPublicacion: string; // AAAA-MM-DD
}

export interface CursoPublicado extends CursoNuevo {
  id: number;
  slug: string;
  creadoPor: number;
  creadoEn: Date;
}

// ─── Tipos del catálogo ────────────────────────────────────────────
// En MySQL: cursos + modulos + clases (+ categorias y evaluaciones).

export interface Clase {
  id: number;
  /** "4.4": módulo.posición */
  codigo: string;
  titulo: string;
  duracionMin: number;
}

export interface Modulo {
  /** modulos.id (la evaluación del módulo se busca por él). */
  id: number;
  numero: number;
  titulo: string;
  clases: Clase[];
}

export interface Curso {
  id: number;
  slug: string;
  titulo: string;
  resumen: string;
  descripcion: string;
  /** Título, resumen y descripción en quechua (db/03 y db/04). null si el curso no tiene ninguno. */
  qu: TextosQuechua | null;
  /** Lo mismo en inglés (db/05: titulo_en, resumen_en, descripcion_en). */
  en: TextosQuechua | null;
  sobre: string;
  aprenderas: string[];
  categoria: Categoria;
  nivel: Nivel;
  horas: number;
  /** Soles; 0 = gratis. */
  precio: number;
  /** Fecha ISO de inicio, o null si no tiene (la base aún no la guarda). */
  inicio: string | null;
  etiqueta: EtiquetaCurso;
  /** Color de la portada: el token de su categoría (var(--cat-…)), cambia con el tema. */
  color: string;
  icono: IconoCurso;
  /** ID de YouTube del primer video (miniatura de la tarjeta: i.ytimg.com/vi/<id>/mqdefault.jpg), o null. */
  miniatura: string | null;
  instructor: { nombre: string; rol: string; bio: string };
  temas: string[];
  modulos: Modulo[];
  totalClases: number;
  /** notaMinima e intentos: de la evaluación final. notaMinimaModulo: la de sus evaluaciones de módulo (null = no tiene). */
  evaluacion: { notaMinima: number; intentos: number; notaMinimaModulo: number | null };
  /** ¿El curso ya tiene evaluación final con preguntas? */
  tieneEvaluacion: boolean;
}

/** Pregunta tal como la ve el estudiante (sin la respuesta correcta). */
export interface Pregunta {
  numero: number;
  enunciado: string;
  opciones: string[]; // A–D
}
interface PreguntaInterna extends Pregunta {
  id: number;
  /** Clase de la que sale la pregunta (preguntas.clase_id, db/06), o null. */
  claseId: number | null;
  opcionIds: number[];
  correcta: number;
}

/** Textos del curso en quechua (titulo_qu, resumen_qu, descripcion_qu). El título sí se traduce; los nombres
    propios (Python, Figma…) ya vienen igual en titulo_qu. Un campo en null → se muestra el original con lang="es".
    Los módulos y las clases siguen en español. */
export interface TextosQuechua {
  titulo: string | null;
  resumen: string | null;
  descripcion: string | null;
}

/** Lo que muestra una tarjeta del catálogo. */
export interface CursoResumen {
  id: number;
  slug: string;
  titulo: string;
  resumen: string;
  /** Título y resumen en quechua (cada uno puede faltar), o null si no hay ninguno. */
  qu: { titulo: string | null; resumen: string | null } | null;
  /** Lo mismo en inglés. */
  en: { titulo: string | null; resumen: string | null } | null;
  categoria: Categoria;
  nivel: Nivel;
  horas: number;
  clases: number;
  /** Soles; 0 = gratis. */
  precio: number;
  /** Fecha ISO de inicio (-05:00) o null. */
  inicio: string | null;
  etiqueta: EtiquetaCurso;
  /** Token de la categoría (var(--cat-…)). */
  color: string;
  icono: IconoCurso;
  /** ID de YouTube del primer video del curso (miniatura), o null. */
  miniatura: string | null;
  /** Texto en el que se busca (título, resumen, temas y clases), ya normalizado. */
  buscable: string;
}

// ─── Tipos del estudiante ──────────────────────────────────────────

export type EstadoPaso = 'completado' | 'en-curso' | 'pendiente' | 'bloqueada';

export interface ResumenInicio {
  continuar: {
    cursoId: number;
    titulo: string;
    tituloLang: Idioma;
    /** "Clase 4.4" (idioma de la interfaz) + el título de la clase (contenido, en español). */
    clase: { id: number; etiqueta: string; titulo: string };
    /** A dónde lleva el botón (accionDeCurso: nunca a una clase bloqueada; si toca, a la evaluación del módulo). */
    accion: AccionCurso;
    /** Portada mini de la tarjeta "Continúa": color de la categoría, icono y miniatura de YouTube.
     *  La categoría también se nombra en la tarjeta (nunca solo color). */
    portada: { color: string; icono: IconoCurso; miniatura: string | null; categoria: Categoria };
    ruta: { nombre: string; estado: EstadoPaso }[];
  } | null;
  /** El curso sin certificado más avanzado; `evaluacion` = ya vio todo y puede rendir la evaluación final. */
  certificado: {
    cursoId: number;
    curso: string;
    cursoLang: Idioma;
    porcentaje: number;
    completadas: number;
    total: number;
    evaluacion: boolean;
    /** Vio todas las clases pero le falta aprobar una evaluación (de módulo o la final): no está terminado. */
    faltaEvaluacion: boolean;
  } | null;
  otros: { titulo: string; tituloLang: Idioma; slug: string; porcentaje: number; faltaEvaluacion: boolean }[];
}

/** "Esta semana" / "Pendiente": lo que el estudiante tiene por hacer, sacado de la base (sin fechas límite). */
export interface Pendiente {
  tipo: 'evaluacion' | 'clase';
  /** Texto de la etiqueta, en el idioma de la interfaz: "Evaluación pendiente" o "Clase 2.3". */
  etiqueta: string;
  /** "Evaluación final" (interfaz) o el título de la clase (contenido, en español). */
  titulo: string;
  tituloLang: Idioma;
  curso: string;
  cursoLang: Idioma;
  href: string;
}

/** Cifras reales del panel de acceso (login y registro). */
export interface ResumenPublico {
  cursos: number;
  clases: number;
  certificados: number;
}

export interface Sugerencia {
  tipo: 'curso' | 'tema';
  texto: string;
  /** Idioma del texto (los temas son módulos: siempre en español). */
  lang: Idioma;
  slug?: string;
}

/** Avance de un estudiante en un curso (Mis cursos, catálogo con sesión, detalle). */
export interface Avance {
  cursoId: number;
  slug: string;
  completadas: number;
  total: number;
  porcentaje: number;
  /** Aprobó la evaluación final: el curso pasa a "Completados". */
  aprobado: boolean;
  nota: number | null;
  /** ¿El curso ya tiene evaluación final? (si no, al 100 % no se ofrece "Rendir evaluación"). */
  tieneEvaluacion: boolean;
  /** Sin aprobar y ya usó todos los intentos: lo que queda es ver el resultado (no "Rendir evaluación"). */
  sinIntentos: boolean;
  /** La evaluación final se puede rendir: 100 % de clases, todos los módulos aprobados y con intentos. */
  evaluacionHabilitada: boolean;
  /** El primer módulo con todas sus clases vistas y su evaluación sin aprobar (lo que toca rendir), o null. */
  moduloPendiente: { id: number; numero: number } | null;
  ultimaClase: Clase;
  /** La primera clase del curso (en orden) que aún no completa: a donde lleva "Continuar". null = vio todas. */
  siguienteClase: Clase | null;
  /** La última clase que de verdad vio: la completada o con video visto más reciente (abrirla sin verla no cuenta).
   *  null = aún no vio ninguna. Es a donde lleva "Repasar". */
  ultimaVista: Clase | null;
  ultimoAcceso: Date;
}

export interface MiCurso extends Avance {
  /** En el idioma elegido si la base lo tiene (titulo_qu / titulo_en); si no, el original (tituloLang = 'es'). */
  titulo: string;
  tituloLang: Idioma;
  categoria: Categoria;
  /** Token de la categoría (var(--cat-…)). */
  color: string;
  icono: IconoCurso;
  /** ID de YouTube del primer video del curso (miniatura), o null. */
  miniatura: string | null;
}

/** En MySQL: certificados. */
export interface Certificado {
  codigo: string;
  usuarioId: number;
  cursoId: number;
  nombre: string;
  emitidoEn: Date;
  estado: 'valido' | 'anulado';
  motivo: string | null;
  anuladoEn: Date | null;
  /** Fase 7: id del administrador que lo anuló. */
  anuladoPor?: number | null;
}

// ─── Utilidades de consulta ────────────────────────────────────────

type Fila = RowDataPacket & Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type Valor = string | number | boolean | Date | null | (string | number)[];

async function filas(sql: string, params: Valor[] = [], conexion: Pool | PoolConnection = db): Promise<Fila[]> {
  const [resultado] = await conexion.query<Fila[]>(sql, params);
  return resultado;
}

async function fila(sql: string, params: Valor[] = []): Promise<Fila | null> {
  return (await filas(sql, params))[0] ?? null;
}

async function ejecutar(sql: string, params: Valor[] = [], conexion: Pool | PoolConnection = db): Promise<ResultSetHeader> {
  const [resultado] = await conexion.query<ResultSetHeader>(sql, params);
  return resultado;
}

/** Un curso es visible si ya llegó su fecha de publicación (aunque esté deshabilitado: los inscritos lo siguen viendo). */
const VISIBLE = 'c.fecha_publicacion <= CURDATE()';
/** En el catálogo, la portada y el buscador: visible y no deshabilitado (estado "borrador"). */
const EN_CATALOGO = `${VISIBLE} AND c.estado = 'publicado'`;

/** Nota mínima y número de preguntas de la evaluación del curso (14 y 3 intentos si aún no tiene). */
const COLUMNAS_EVALUACION = `
  COALESCE(e.nota_minima, 14) AS nota_minima,
  COALESCE(e.intentos, 3) AS intentos_max,
  (SELECT COUNT(*) FROM preguntas p WHERE p.evaluacion_id = e.id) AS preguntas`;

const UN_DIA_MS = 24 * 60 * 60 * 1000;

// ─── Usuarios ──────────────────────────────────────────────────────

function aUsuario(f: Fila): Usuario {
  return {
    id: f.id,
    nombre: f.nombre,
    correo: f.correo,
    passwordHash: f.password_hash,
    rol: f.rol,
    activo: f.activo === undefined ? true : Boolean(f.activo),
    creadoEn: f.creado_en,
  };
}

export async function buscarUsuarioPorCorreo(correo: string): Promise<Usuario | null> {
  const f = await fila('SELECT id, nombre, correo, password_hash, rol, activo, creado_en FROM usuarios WHERE correo = ?', [correo]);
  return f && aUsuario(f);
}

export async function buscarUsuarioPorId(id: number): Promise<Usuario | null> {
  const f = await fila('SELECT id, nombre, correo, password_hash, rol, activo, creado_en FROM usuarios WHERE id = ?', [id]);
  return f && aUsuario(f);
}

/** Crea el usuario. Devuelve null si el correo ya existe (índice único de la tabla). */
export async function crearUsuario(datos: {
  nombre: string;
  correo: string;
  passwordHash: string;
  rol: Rol;
}): Promise<Usuario | null> {
  try {
    const r = await ejecutar('INSERT INTO usuarios (nombre, correo, password_hash, rol) VALUES (?, ?, ?, ?)', [
      datos.nombre,
      datos.correo,
      datos.passwordHash,
      datos.rol,
    ]);
    return buscarUsuarioPorId(r.insertId);
  } catch (e) {
    if ((e as { code?: string }).code === 'ER_DUP_ENTRY') return null;
    throw e;
  }
}

/** Corrige el nombre del usuario (así saldrá en los certificados que emita después). */
export async function actualizarNombre(usuarioId: number, nombre: string): Promise<Usuario | null> {
  await ejecutar('UPDATE usuarios SET nombre = ? WHERE id = ?', [nombre, usuarioId]);
  return buscarUsuarioPorId(usuarioId);
}

// ─── Sesiones ──────────────────────────────────────────────────────

export async function crearSesion(id: string, usuarioId: number, expiraEn: Date): Promise<void> {
  // De paso se limpian las sesiones vencidas.
  await ejecutar('DELETE FROM sesiones WHERE expira_en <= NOW()');
  await ejecutar('INSERT INTO sesiones (id, usuario_id, expira_en) VALUES (?, ?, ?)', [id, usuarioId, expiraEn]);
}

/** Devuelve la sesión vigente y su usuario; borra la sesión si ya venció. */
export async function buscarSesion(id: string): Promise<{ sesion: Sesion; usuario: Usuario } | null> {
  const f = await fila(
    `SELECT s.id AS sesion_id, s.usuario_id, s.expira_en, s.creado_en AS sesion_creada,
            u.id, u.nombre, u.correo, u.password_hash, u.rol, u.activo, u.creado_en
       FROM sesiones s JOIN usuarios u ON u.id = s.usuario_id
      WHERE s.id = ? AND u.activo = 1`,
    [id],
  );
  if (!f) return null;
  const expiraEn: Date = f.expira_en;
  if (expiraEn.getTime() <= Date.now()) {
    await eliminarSesion(id);
    return null;
  }
  return {
    sesion: { id: f.sesion_id, usuarioId: f.usuario_id, expiraEn, creadoEn: f.sesion_creada },
    usuario: aUsuario(f),
  };
}

export async function eliminarSesion(id: string): Promise<void> {
  await ejecutar('DELETE FROM sesiones WHERE id = ?', [id]);
}

// ─── Intentos de login ─────────────────────────────────────────────

export async function registrarIntento(datos: { correo: string; ip: string; exito: boolean }): Promise<void> {
  await ejecutar('INSERT INTO intentos_login (correo, ip, exito, creado_en) VALUES (?, ?, ?, ?)', [
    datos.correo,
    datos.ip,
    datos.exito,
    new Date(),
  ]);
}

/** Intentos de ese correo desde una fecha, del más antiguo al más reciente. */
export async function intentosRecientes(correo: string, desde: Date): Promise<IntentoLogin[]> {
  const lista = await filas(
    'SELECT id, correo, ip, exito, creado_en FROM intentos_login WHERE correo = ? AND creado_en >= ? ORDER BY creado_en, id',
    [correo, desde],
  );
  return lista.map((f) => ({ id: f.id, correo: f.correo, ip: f.ip, exito: Boolean(f.exito), creadoEn: f.creado_en }));
}

// ─── Registros rechazados por correo existente (límite por IP) ─────

export async function registrarRegistroRechazado(ip: string): Promise<void> {
  await ejecutar('INSERT INTO intentos_registro (ip, creado_en) VALUES (?, ?)', [ip, new Date()]);
  await ejecutar('DELETE FROM intentos_registro WHERE creado_en < ?', [new Date(Date.now() - UN_DIA_MS)]);
}

/** Fechas de los rechazos de esa IP desde una fecha, del más antiguo al más reciente. */
export async function registrosRechazadosRecientes(ip: string, desde: Date): Promise<Date[]> {
  const lista = await filas('SELECT creado_en FROM intentos_registro WHERE ip = ? AND creado_en >= ? ORDER BY creado_en, id', [ip, desde]);
  return lista.map((f) => f.creado_en as Date);
}

// ─── Catálogo ──────────────────────────────────────────────────────

const aClase = (f: Fila): Clase => ({ id: f.id, codigo: f.codigo, titulo: f.titulo, duracionMin: f.duracion_min });

/** Versión traducida (sufijo _qu o _en): título, resumen y descripción (vacío → null). null si no tiene ninguno. */
function textosTraducidos(c: Fila, sufijo: 'qu' | 'en'): TextosQuechua | null {
  const texto = (v: unknown) => (v as string | null)?.trim() || null;
  const tr = { titulo: texto(c[`titulo_${sufijo}`]), resumen: texto(c[`resumen_${sufijo}`]), descripcion: texto(c[`descripcion_${sufijo}`]) };
  return tr.titulo || tr.resumen || tr.descripcion ? tr : null;
}

/**
 * Arma los cursos completos (con módulos y clases) que cumplen la condición.
 * 3 consultas: cursos, módulos y clases.
 */
async function cargarCursos(condicion: string, params: Valor[] = []): Promise<Curso[]> {
  const cursos = await filas(
    `SELECT c.id, c.slug, c.titulo, c.titulo_qu, c.titulo_en, c.resumen, c.descripcion, c.resumen_qu, c.descripcion_qu,
            c.resumen_en, c.descripcion_en,
            cat.slug AS categoria, c.nivel, c.horas, c.precio,
            c.etiqueta, c.color, c.icono, c.instructor, ${COLUMNAS_EVALUACION},
            (SELECT MIN(em.nota_minima) FROM evaluaciones em WHERE em.curso_id = c.id AND em.modulo_id IS NOT NULL) AS nota_modulo
       FROM cursos c
       JOIN categorias cat ON cat.id = c.categoria_id
       LEFT JOIN evaluaciones e ON e.curso_id = c.id AND e.modulo_id IS NULL
      WHERE ${condicion}
      ORDER BY c.id`,
    params,
  );
  if (cursos.length === 0) return [];
  // «Destacado» solo en UN curso: el de la portada (cursoDestacado). La semilla marca 6 como destacados y la
  // insignia en los 6 primeros del catálogo dejaba de destacar nada; en la base no se cambia nada.
  const destacadoId = await idDestacado();
  const ids = cursos.map((c) => c.id as number);
  const modulos = await filas('SELECT id, curso_id, numero, titulo FROM modulos WHERE curso_id IN (?) ORDER BY curso_id, numero', [ids]);
  const clases = await filas(
    `SELECT cl.id, cl.modulo_id, m.curso_id, cl.codigo, cl.titulo, cl.duracion_min, cl.video_youtube_id
       FROM clases cl JOIN modulos m ON m.id = cl.modulo_id
      WHERE m.curso_id IN (?)
      ORDER BY m.curso_id, cl.posicion`,
    [ids],
  );
  // Miniatura: el video de la primera clase (posición más baja) de cada curso.
  const miniaturas = new Map<number, string | null>();
  for (const cl of clases) if (!miniaturas.has(cl.curso_id)) miniaturas.set(cl.curso_id, cl.video_youtube_id ?? null);
  const clasesPorModulo = new Map<number, Clase[]>();
  for (const cl of clases) {
    const lista = clasesPorModulo.get(cl.modulo_id) ?? [];
    lista.push(aClase(cl));
    clasesPorModulo.set(cl.modulo_id, lista);
  }
  const modulosPorCurso = new Map<number, Modulo[]>();
  for (const m of modulos) {
    const lista = modulosPorCurso.get(m.curso_id) ?? [];
    lista.push({ id: m.id, numero: m.numero, titulo: m.titulo, clases: clasesPorModulo.get(m.id) ?? [] });
    modulosPorCurso.set(m.curso_id, lista);
  }
  return cursos.map((c): Curso => {
    const mods = modulosPorCurso.get(c.id) ?? [];
    const titulosModulos = mods.map((m) => m.titulo);
    return {
      id: c.id,
      slug: c.slug,
      titulo: c.titulo,
      resumen: c.resumen,
      descripcion: c.descripcion,
      qu: textosTraducidos(c, 'qu'),
      en: textosTraducidos(c, 'en'),
      sobre: c.descripcion,
      aprenderas: titulosModulos,
      categoria: c.categoria,
      nivel: c.nivel,
      horas: c.horas,
      precio: Number(c.precio),
      inicio: null,
      etiqueta: c.etiqueta === 'destacado' && c.id !== destacadoId ? null : (c.etiqueta ?? null),
      color: colorDeCategoria(c.categoria),
      icono: c.icono,
      miniatura: miniaturas.get(c.id) ?? null,
      instructor: { nombre: c.instructor, rol: t(idiomaInterfaz(), 'curso.canalYoutube'), bio: '' },
      temas: titulosModulos,
      modulos: mods,
      totalClases: mods.reduce((s, m) => s + m.clases.length, 0),
      evaluacion: { notaMinima: c.nota_minima, intentos: c.intentos_max, notaMinimaModulo: c.nota_modulo === null ? null : Number(c.nota_modulo) },
      tieneEvaluacion: c.preguntas > 0,
    };
  });
}

async function cursoPorId(id: number): Promise<Curso | null> {
  return (await cargarCursos(`c.id = ? AND ${VISIBLE}`, [id]))[0] ?? null;
}

function clasesDe(curso: Curso): Clase[] {
  return curso.modulos.flatMap((m) => m.clases);
}

function aResumen(c: Curso): CursoResumen {
  const buscable = normalizarBusqueda(
    // También se encuentra por su título y resumen en quechua e inglés.
    [c.titulo, c.resumen, c.qu?.titulo ?? '', c.qu?.resumen ?? '', c.en?.titulo ?? '', c.en?.resumen ?? '', ...c.temas, ...clasesDe(c).map((cl) => cl.titulo)].join(' · '),
  );
  return {
    id: c.id,
    slug: c.slug,
    titulo: c.titulo,
    resumen: c.resumen,
    categoria: c.categoria,
    nivel: c.nivel,
    horas: c.horas,
    clases: c.totalClases,
    qu: c.qu && { titulo: c.qu.titulo, resumen: c.qu.resumen },
    en: c.en && { titulo: c.en.titulo, resumen: c.en.resumen },
    precio: c.precio,
    inicio: c.inicio,
    etiqueta: c.etiqueta,
    color: c.color,
    icono: c.icono,
    miniatura: c.miniatura,
    buscable,
  };
}

/** Todos los cursos del catálogo: los destacados primero y luego del más antiguo al más nuevo. */
export async function listarCursos(): Promise<CursoResumen[]> {
  const cursos = await cargarCursos(EN_CATALOGO);
  return cursos
    .sort((a, b) => Number(b.etiqueta === 'destacado') - Number(a.etiqueta === 'destacado') || a.id - b.id)
    .map(aResumen);
}

export async function cursoPorSlug(slug: string): Promise<Curso | null> {
  return (await cargarCursos(`c.slug = ? AND ${VISIBLE}`, [slug]))[0] ?? null;
}

/** Id del curso de la portada pública: el primer destacado (o el primero del catálogo); null si no hay cursos. */
async function idDestacado(): Promise<number | null> {
  const f = await fila(`SELECT c.id FROM cursos c WHERE ${EN_CATALOGO} ORDER BY c.etiqueta = 'destacado' DESC, c.id LIMIT 1`);
  return f ? (f.id as number) : null;
}

/**
 * ID de YouTube de la miniatura de la PRIMERA tarjeta del catálogo sin filtros (la del curso de idDestacado,
 * que listarCursos pone primero). /catalogo la precarga desde el HTML: es el LCP en el celular. null si no hay.
 */
export async function miniaturaPrimeraTarjeta(): Promise<string | null> {
  const f = await fila(
    `SELECT (SELECT cl.video_youtube_id FROM clases cl JOIN modulos m ON m.id = cl.modulo_id
              WHERE m.curso_id = c.id ORDER BY cl.posicion LIMIT 1) AS miniatura
       FROM cursos c WHERE ${EN_CATALOGO} ORDER BY c.etiqueta = 'destacado' DESC, c.id LIMIT 1`,
  );
  return (f?.miniatura as string | null | undefined) ?? null;
}

/** El curso de la portada pública: el primer destacado (o el primero del catálogo). Es el único con «Destacado». */
export async function cursoDestacado(): Promise<Curso | null> {
  const id = await idDestacado();
  return id === null ? null : cursoPorId(id);
}

/** Act. 24: ¿existe un curso con este id? (si no, /evaluacion/[id] y /resultado/[id] muestran la 404). */
export async function existeCurso(id: number): Promise<boolean> {
  return (await fila(`SELECT 1 FROM cursos c WHERE c.id = ? AND ${VISIBLE}`, [id])) !== null;
}

/** Curso (y módulo) para las migas de pan de Evaluación y Resultado; null si no existe o no está visible. */
export async function cursoParaMigas(
  id: number,
  moduloId: number | null = null,
): Promise<{ id: number; slug: string; titulo: string; tituloLang: Idioma; modulo: { id: number; numero: number } | null } | null> {
  if (!(await existeCurso(id))) return null;
  const curso = await cursoPorId(id);
  if (!curso) return null;
  const m = moduloId === null ? null : curso.modulos.find((x) => x.id === moduloId);
  if (moduloId !== null && !m) return null;
  return { id: curso.id, slug: curso.slug, ...tituloDeCurso(curso), modulo: m ? { id: m.id, numero: m.numero } : null };
}

// ─── Inscripciones y avance ────────────────────────────────────────

/** Módulo con evaluación (db/07): si ya vio todas sus clases y si la aprobó (mejor nota ≥ mínima). */
interface ModuloConEvaluacion {
  id: number;
  numero: number;
  completo: boolean;
  aprobado: boolean;
}

/** Módulos con evaluación (con preguntas) de esos cursos, en orden, con lo que hizo el estudiante. */
async function modulosConEvaluacion(usuarioId: number, cursoIds: number[]): Promise<Map<number, ModuloConEvaluacion[]>> {
  const mapa = new Map<number, ModuloConEvaluacion[]>();
  if (cursoIds.length === 0) return mapa;
  const lista = await filas(
    `SELECT m.curso_id, m.id, m.numero, e.nota_minima,
            (SELECT COUNT(*) FROM clases cl WHERE cl.modulo_id = m.id) AS total,
            (SELECT COUNT(*) FROM progreso_clases p JOIN clases cl ON cl.id = p.clase_id
              WHERE cl.modulo_id = m.id AND p.usuario_id = ?) AS hechas,
            (SELECT MAX(ie.nota) FROM intentos_evaluacion ie
              WHERE ie.evaluacion_id = e.id AND ie.usuario_id = ? AND ie.enviado_en IS NOT NULL) AS mejor
       FROM modulos m JOIN evaluaciones e ON e.modulo_id = m.id
      WHERE m.curso_id IN (?) AND EXISTS (SELECT 1 FROM preguntas p WHERE p.evaluacion_id = e.id)
      ORDER BY m.curso_id, m.numero`,
    [usuarioId, usuarioId, cursoIds],
  );
  for (const f of lista) {
    const suyos = mapa.get(f.curso_id) ?? [];
    suyos.push({
      id: f.id,
      numero: f.numero,
      completo: Number(f.hechas) >= Number(f.total),
      aprobado: f.mejor !== null && Number(f.mejor) >= f.nota_minima,
    });
    mapa.set(f.curso_id, suyos);
  }
  return mapa;
}

/** Avance (y datos de la tarjeta) de las inscripciones del estudiante, del último abierto al más antiguo. */
async function avancesDe(usuarioId: number, cursoId?: number): Promise<MiCurso[]> {
  const lista = await filas(
    `SELECT i.curso_id, c.slug, c.titulo, c.titulo_qu, c.titulo_en, cat.slug AS categoria, c.icono, i.miniatura,
            COALESCE(i.ultimo_acceso, i.inscrito_en) AS ultimo_acceso,
            (SELECT COUNT(*) FROM clases cl JOIN modulos m ON m.id = cl.modulo_id WHERE m.curso_id = i.curso_id) AS total,
            (SELECT COUNT(*) FROM progreso_clases p JOIN clases cl ON cl.id = p.clase_id JOIN modulos m ON m.id = cl.modulo_id
              WHERE m.curso_id = i.curso_id AND p.usuario_id = i.usuario_id) AS completadas,
            (SELECT MAX(ie.nota) FROM intentos_evaluacion ie
              WHERE ie.usuario_id = i.usuario_id AND ie.evaluacion_id = e.id AND ie.enviado_en IS NOT NULL) AS nota,
            (SELECT COUNT(*) FROM intentos_evaluacion ie
              WHERE ie.usuario_id = i.usuario_id AND ie.evaluacion_id = e.id AND ie.enviado_en IS NOT NULL) AS enviados,
            ${COLUMNAS_EVALUACION},
            uc.id, uc.codigo, uc.titulo AS clase_titulo, uc.duracion_min,
            sc.id AS sig_id, sc.codigo AS sig_codigo, sc.titulo AS sig_titulo, sc.duracion_min AS sig_duracion,
            cc.id AS comp_id, cc.codigo AS comp_codigo, cc.titulo AS comp_titulo, cc.duracion_min AS comp_duracion, i.comp_en,
            vc.id AS vis_id, vc.codigo AS vis_codigo, vc.titulo AS vis_titulo, vc.duracion_min AS vis_duracion, i.vis_en
       FROM (
              -- Clase que muestra la tarjeta: la última vista o, si no hay, la primera del curso.
              -- Se calcula aquí (tabla derivada) porque TiDB no acepta subconsultas dentro del ON de un JOIN.
              SELECT ii.*, COALESCE(ii.ultima_clase_id,
                       (SELECT cl.id FROM clases cl JOIN modulos m ON m.id = cl.modulo_id
                         WHERE m.curso_id = ii.curso_id ORDER BY cl.posicion LIMIT 1)) AS clase_mostrada,
                     -- La siguiente sin completar (en orden): a donde lleva "Continuar".
                     (SELECT cl.id FROM clases cl JOIN modulos m ON m.id = cl.modulo_id
                       WHERE m.curso_id = ii.curso_id
                         AND NOT EXISTS (SELECT 1 FROM progreso_clases p WHERE p.clase_id = cl.id AND p.usuario_id = ii.usuario_id)
                       ORDER BY cl.posicion LIMIT 1) AS clase_siguiente,
                     -- "Repasar": la última clase que de verdad vio = la completada o la del video visto más reciente
                     -- (se elige en Node entre las dos). Abrir una clase sin verla no cuenta.
                     (SELECT p.clase_id FROM progreso_clases p JOIN clases cl ON cl.id = p.clase_id JOIN modulos m ON m.id = cl.modulo_id
                       WHERE p.usuario_id = ii.usuario_id AND m.curso_id = ii.curso_id
                       ORDER BY p.completada_en DESC, cl.posicion DESC LIMIT 1) AS clase_completada,
                     (SELECT MAX(p.completada_en) FROM progreso_clases p JOIN clases cl ON cl.id = p.clase_id JOIN modulos m ON m.id = cl.modulo_id
                       WHERE p.usuario_id = ii.usuario_id AND m.curso_id = ii.curso_id) AS comp_en,
                     (SELECT v.clase_id FROM vistas_video v JOIN clases cl ON cl.id = v.clase_id JOIN modulos m ON m.id = cl.modulo_id
                       WHERE v.usuario_id = ii.usuario_id AND m.curso_id = ii.curso_id AND v.segundos_vistos > 0
                       ORDER BY v.actualizado_en DESC, cl.posicion DESC LIMIT 1) AS clase_vista,
                     (SELECT MAX(v.actualizado_en) FROM vistas_video v JOIN clases cl ON cl.id = v.clase_id JOIN modulos m ON m.id = cl.modulo_id
                       WHERE v.usuario_id = ii.usuario_id AND m.curso_id = ii.curso_id AND v.segundos_vistos > 0) AS vis_en,
                     -- Miniatura de la tarjeta: el video de la primera clase del curso.
                     (SELECT cl.video_youtube_id FROM clases cl JOIN modulos m ON m.id = cl.modulo_id
                       WHERE m.curso_id = ii.curso_id ORDER BY cl.posicion LIMIT 1) AS miniatura
                FROM inscripciones ii
               WHERE ii.usuario_id = ? ${cursoId === undefined ? '' : 'AND ii.curso_id = ?'}
            ) i
       JOIN cursos c ON c.id = i.curso_id
       JOIN categorias cat ON cat.id = c.categoria_id
       LEFT JOIN evaluaciones e ON e.curso_id = c.id AND e.modulo_id IS NULL
       LEFT JOIN clases uc ON uc.id = i.clase_mostrada
       LEFT JOIN clases sc ON sc.id = i.clase_siguiente
       LEFT JOIN clases cc ON cc.id = i.clase_completada
       LEFT JOIN clases vc ON vc.id = i.clase_vista
      WHERE ${VISIBLE}
      ORDER BY ultimo_acceso DESC, i.id DESC`,
    cursoId === undefined ? [usuarioId] : [usuarioId, cursoId],
  );
  const modulos = await modulosConEvaluacion(usuarioId, lista.map((f) => f.curso_id as number));
  return lista
    .filter((f) => f.id !== null) // curso sin clases: no hay nada que mostrar
    .map((f): MiCurso => {
      const nota = f.nota === null ? null : Number(f.nota);
      const aprobado = nota !== null && nota >= f.nota_minima;
      const sinIntentos = !aprobado && f.preguntas > 0 && f.enviados >= f.intentos_max;
      const mods = modulos.get(f.curso_id) ?? [];
      const pendiente = mods.find((m) => m.completo && !m.aprobado);
      return {
        cursoId: f.curso_id,
        slug: f.slug,
        completadas: f.completadas,
        total: f.total,
        porcentaje: f.total ? Math.floor((f.completadas / f.total) * 100) : 0,
        aprobado,
        nota,
        tieneEvaluacion: f.preguntas > 0,
        sinIntentos,
        evaluacionHabilitada:
          !aprobado && !sinIntentos && f.preguntas > 0 && f.completadas >= f.total && mods.every((m) => m.aprobado),
        moduloPendiente: !aprobado && pendiente ? { id: pendiente.id, numero: pendiente.numero } : null,
        ultimaClase: { id: f.id, codigo: f.codigo, titulo: f.clase_titulo, duracionMin: f.duracion_min },
        siguienteClase: f.sig_id === null ? null : { id: f.sig_id, codigo: f.sig_codigo, titulo: f.sig_titulo, duracionMin: f.sig_duracion },
        ultimaVista:
          f.vis_id !== null && (f.comp_id === null || new Date(f.vis_en).getTime() > new Date(f.comp_en).getTime())
            ? { id: f.vis_id, codigo: f.vis_codigo, titulo: f.vis_titulo, duracionMin: f.vis_duracion }
            : f.comp_id !== null
              ? { id: f.comp_id, codigo: f.comp_codigo, titulo: f.comp_titulo, duracionMin: f.comp_duracion }
              : null,
        ultimoAcceso: f.ultimo_acceso,
        ...tituloLocal({ titulo: f.titulo, titulo_qu: f.titulo_qu, titulo_en: f.titulo_en }),
        categoria: f.categoria,
        color: colorDeCategoria(f.categoria),
        icono: f.icono,
        miniatura: f.miniatura ?? null,
      };
    });
}

/** A dónde lleva "Continuar": la siguiente clase sin completar o, si ya vio todas, la última que abrió. */
export function claseContinuar(a: Avance): Clase {
  return a.siguienteClase ?? a.ultimaClase;
}

/** "Repasar" (acción secundaria): la última clase que de verdad vio (ultimaVista), si la acción principal lleva a
 *  otra parte. Sin clases vistas no hay nada que repasar. */
export function claseRepasar(a: Avance): Clase | null {
  if (!a.ultimaVista) return null;
  const accion = accionDeCurso(a);
  return accion.href === `/clase/${a.ultimaVista.id}` ? null : a.ultimaVista;
}

// A dónde lleva la acción principal de un curso inscrito (Mis cursos y la tarjeta del Detalle del curso):
// repasar (aprobado), ver el resultado (usó sus intentos sin aprobar), la evaluación del módulo que toca
// (terminó sus clases), la final (habilitada: 100 % y módulos aprobados) o la siguiente clase sin completar.
// Una sola regla para las dos pantallas, así "Continuar" nunca lleva a una clase bloqueada.
export interface AccionCurso {
  texto: string;
  href: string;
  /** 'repasar' | 'resultado' | 'modulo' | 'final' | 'clase': para elegir el icono o el texto de apoyo. */
  tipo: 'repasar' | 'resultado' | 'modulo' | 'final' | 'clase';
  /** Con tipo 'modulo' o 'final': el nombre de lo que sigue ("Evaluación del módulo 1", "Evaluación final"), para
   *  que la tarjeta diga "Siguiente: Evaluación del módulo 1" y no la clase siguiente (que aún está bloqueada). */
  paso?: string;
}

export function accionDeCurso(c: Avance, idioma: Idioma = idiomaInterfaz()): AccionCurso {
  if (c.aprobado) return { tipo: 'repasar', texto: t(idioma, 'misCursos.repasar'), href: `/clase/${(c.ultimaVista ?? c.ultimaClase).id}` };
  if (c.sinIntentos) return { tipo: 'resultado', texto: t(idioma, 'misCursos.verResultado'), href: `/resultado/${c.cursoId}` };
  if (c.moduloPendiente) {
    return {
      tipo: 'modulo',
      texto: t(idioma, 'misCursos.rendirModulo', { n: c.moduloPendiente.numero }),
      href: `/evaluacion/${c.cursoId}?modulo=${c.moduloPendiente.id}`,
      paso: t(idioma, 'semana.evaluacionModulo', { n: c.moduloPendiente.numero }),
    };
  }
  if (c.evaluacionHabilitada) {
    return { tipo: 'final', texto: t(idioma, 'misCursos.rendir'), href: `/evaluacion/${c.cursoId}`, paso: t(idioma, 'semana.evaluacionFinal') };
  }
  if (c.completadas >= c.total) return { tipo: 'repasar', texto: t(idioma, 'misCursos.repasar'), href: `/clase/${(c.ultimaVista ?? c.ultimaClase).id}` };
  return { tipo: 'clase', texto: t(idioma, 'misCursos.continuar'), href: `/clase/${claseContinuar(c).id}` };
}

/** Vio el 100 % de las clases, pero aún no aprueba: le falta una evaluación (de módulo o la final) por aprobar.
 *  Inicio y Mis cursos dicen entonces "100 % de clases · falta la evaluación" para que no parezca terminado. */
export function faltaEvaluacion(a: Avance): boolean {
  return !a.aprobado && (a.tieneEvaluacion || a.moduloPendiente !== null) && a.total > 0 && a.completadas >= a.total;
}

/** Avance del estudiante en cada curso inscrito, del último abierto al más antiguo. */
export async function avanceDeEstudiante(usuarioId: number): Promise<Avance[]> {
  return avancesDe(usuarioId);
}

/** Act. 23: un curso deshabilitado (estado "borrador") ya no acepta inscripciones nuevas (los inscritos siguen). */
export async function aceptaInscripciones(cursoId: number): Promise<boolean> {
  return (await fila(`SELECT 1 FROM cursos c WHERE c.id = ? AND ${EN_CATALOGO}`, [cursoId])) !== null;
}

/** Avance en un curso, o null si no está inscrito. */
export async function avanceEnCurso(usuarioId: number, cursoId: number): Promise<Avance | null> {
  return (await avancesDe(usuarioId, cursoId))[0] ?? null;
}

/**
 * Inscribe al estudiante (sin repetir: índice único usuario_id + curso_id).
 * Devuelve el avance; la última clase "vista" es la primera del curso.
 */
export async function inscribir(usuarioId: number, cursoId: number): Promise<Avance | null> {
  const ya = await avanceEnCurso(usuarioId, cursoId);
  if (ya) return ya;
  if (!(await aceptaInscripciones(cursoId))) return null; // Fase 7: ya no acepta inscripciones
  const primera = await fila(
    'SELECT cl.id FROM clases cl JOIN modulos m ON m.id = cl.modulo_id WHERE m.curso_id = ? ORDER BY cl.posicion LIMIT 1',
    [cursoId],
  );
  if (!primera) return null; // sin clases
  await ejecutar(
    'INSERT IGNORE INTO inscripciones (usuario_id, curso_id, ultima_clase_id, ultimo_acceso) VALUES (?, ?, ?, NOW())',
    [usuarioId, cursoId, primera.id],
  );
  return avanceEnCurso(usuarioId, cursoId);
}

/** Mis cursos: en curso (sin aprobar) y completados (evaluación aprobada). */
export async function misCursos(usuarioId: number): Promise<{ enCurso: MiCurso[]; completados: MiCurso[] }> {
  const lista = await avancesDe(usuarioId);
  return { enCurso: lista.filter((c) => !c.aprobado), completados: lista.filter((c) => c.aprobado) };
}

/**
 * El último curso aprobado (aviso de Mis cursos). `codigo` es null si aún no confirma su nombre
 * para emitir el certificado: el aviso lleva entonces a /resultado/{cursoId}.
 */
export async function certificadoListo(
  usuarioId: number,
): Promise<{ curso: string; cursoLang: Idioma; slug: string; cursoId: number; nota: number; codigo: string | null } | null> {
  const aprobado = (await avancesDe(usuarioId)).find((a) => a.aprobado);
  if (!aprobado) return null;
  const cert = await fila("SELECT codigo FROM certificados WHERE usuario_id = ? AND curso_id = ? AND estado = 'valido'", [
    usuarioId,
    aprobado.cursoId,
  ]);
  return { curso: aprobado.titulo, cursoLang: aprobado.tituloLang, slug: aprobado.slug, cursoId: aprobado.cursoId, nota: aprobado.nota!, codigo: cert?.codigo ?? null };
}

// ─── Inicio del estudiante ─────────────────────────────────────────

const MAX_PASOS_RUTA = 6; // + "Evaluación" = 7 elementos (Ley de Miller)

export async function inicioDeEstudiante(usuarioId: number): Promise<ResumenInicio> {
  // Solo los cursos que aún no aprueba (los aprobados están en "Completados").
  const avances = (await avancesDe(usuarioId)).filter((a) => !a.aprobado);
  if (avances.length === 0) return { continuar: null, certificado: null, otros: [] };

  // Continúa: el curso que abrió por última vez. La ruta: un paso por módulo.
  const actual = avances[0];
  const conEvaluacion = (await modulosConEvaluacion(usuarioId, [actual.cursoId])).get(actual.cursoId) ?? [];
  const modulos = await filas(
    `SELECT m.id, m.numero, COUNT(cl.id) AS total, COUNT(p.clase_id) AS hechas
       FROM modulos m
       JOIN clases cl ON cl.modulo_id = m.id
       LEFT JOIN progreso_clases p ON p.clase_id = cl.id AND p.usuario_id = ?
      WHERE m.curso_id = ?
      GROUP BY m.id, m.numero
      ORDER BY m.numero`,
    [usuarioId, actual.cursoId],
  );
  let enCursoMarcado = false;
  let ruta: { nombre: string; estado: EstadoPaso }[] = modulos.map((m) => {
    let estado: EstadoPaso = 'pendiente';
    // Completado = vio sus clases y, si el módulo tiene evaluación, la aprobó (si no, sigue "En curso").
    const evaluacion = conEvaluacion.find((e) => e.id === m.id);
    if (m.hechas >= m.total && (!evaluacion || evaluacion.aprobado)) estado = 'completado';
    else if (!enCursoMarcado) {
      estado = 'en-curso';
      enCursoMarcado = true;
    }
    return { nombre: t(idiomaInterfaz(), 'inicio.modulo', { n: m.numero }), estado };
  });
  // Muchos módulos: se muestran los que rodean al actual.
  if (ruta.length > MAX_PASOS_RUTA) {
    const i = Math.max(0, ruta.findIndex((p) => p.estado === 'en-curso'));
    const desde = Math.min(Math.max(0, i - 2), ruta.length - MAX_PASOS_RUTA);
    ruta = ruta.slice(desde, desde + MAX_PASOS_RUTA);
  }
  const listo = actual.evaluacionHabilitada;
  ruta.push({ nombre: t(idiomaInterfaz(), 'inicio.evaluacion'), estado: listo ? 'en-curso' : 'bloqueada' });

  // Próximo certificado: el curso más avanzado que aún puede dar certificado (sin aprobar, con evaluación
  // por delante o clases por ver, y con intentos). A igual avance, el que abrió último.
  const candidatos = avances.filter((a) => !a.sinIntentos && (a.tieneEvaluacion || a.completadas < a.total));
  const proximo = [...candidatos].sort((a, b) => b.porcentaje - a.porcentaje)[0];
  const puedeRendir = (a: MiCurso) => a.evaluacionHabilitada;

  return {
    continuar: {
      cursoId: actual.cursoId,
      titulo: actual.titulo,
      tituloLang: actual.tituloLang,
      clase: { id: claseContinuar(actual).id, etiqueta: t(idiomaInterfaz(), 'inicio.clase', { codigo: claseContinuar(actual).codigo }), titulo: claseContinuar(actual).titulo },
      accion: accionDeCurso(actual),
      portada: { color: actual.color, icono: actual.icono, miniatura: actual.miniatura, categoria: actual.categoria },
      ruta,
    },
    certificado: proximo
      ? {
          cursoId: proximo.cursoId,
          curso: proximo.titulo,
          cursoLang: proximo.tituloLang,
          porcentaje: proximo.porcentaje,
          completadas: proximo.completadas,
          total: proximo.total,
          evaluacion: puedeRendir(proximo),
          faltaEvaluacion: faltaEvaluacion(proximo),
        }
      : null,
    otros: avances
      .slice(1, 5)
      .map((a) => ({ titulo: a.titulo, tituloLang: a.tituloLang, slug: a.slug, porcentaje: a.porcentaje, faltaEvaluacion: faltaEvaluacion(a) })),
  };
}

/**
 * "Esta semana" del Inicio y "Pendiente" de Notificaciones: primero las evaluaciones finales que ya puede
 * rendir (todas las clases vistas, con intentos), luego la próxima clase sin ver de cada curso en curso,
 * del último abierto al más antiguo. Los cursos aprobados no aparecen.
 */
export async function pendientesDeEstudiante(usuarioId: number, limite = 6): Promise<Pendiente[]> {
  const avances = (await avancesDe(usuarioId)).filter((a) => !a.aprobado);
  const ui = idiomaInterfaz();
  const evaluaciones: Pendiente[] = avances.flatMap((a): Pendiente[] => {
    const comun = { tipo: 'evaluacion' as const, etiqueta: t(ui, 'semana.evaluacionPendiente'), tituloLang: ui, curso: a.titulo, cursoLang: a.tituloLang };
    if (a.moduloPendiente) {
      // Evaluación del módulo que ya terminó: aprobarla desbloquea el siguiente.
      return [{ ...comun, titulo: t(ui, 'semana.evaluacionModulo', { n: a.moduloPendiente.numero }), href: `/evaluacion/${a.cursoId}?modulo=${a.moduloPendiente.id}` }];
    }
    if (a.evaluacionHabilitada) return [{ ...comun, titulo: t(ui, 'semana.evaluacionFinal'), href: `/evaluacion/${a.cursoId}` }];
    return [];
  });
  // La próxima clase sin ver solo si está abierta (con un módulo por aprobar, lo que toca es su evaluación).
  const enCurso = avances.filter((a) => a.completadas < a.total && !a.moduloPendiente);
  if (enCurso.length === 0) return evaluaciones.slice(0, limite);
  // La primera clase sin ver de cada curso (en el orden del curso).
  const sinVer = await filas(
    `SELECT m.curso_id, cl.id, cl.codigo, cl.titulo
       FROM clases cl JOIN modulos m ON m.id = cl.modulo_id
      WHERE m.curso_id IN (?)
        AND NOT EXISTS (SELECT 1 FROM progreso_clases p WHERE p.clase_id = cl.id AND p.usuario_id = ?)
      ORDER BY m.curso_id, cl.posicion`,
    [enCurso.map((a) => a.cursoId), usuarioId],
  );
  const proxima = new Map<number, Fila>();
  for (const f of sinVer) if (!proxima.has(f.curso_id)) proxima.set(f.curso_id, f);
  const clases: Pendiente[] = enCurso.flatMap((a) => {
    const f = proxima.get(a.cursoId);
    if (!f) return [];
    return [{
      tipo: 'clase' as const,
      etiqueta: t(ui, 'inicio.clase', { codigo: f.codigo }),
      titulo: f.titulo,
      tituloLang: 'es' as const,
      curso: a.titulo,
      cursoLang: a.tituloLang,
      href: `/clase/${f.id}`,
    }];
  });
  return [...evaluaciones, ...clases].slice(0, limite);
}

/** Panel del login y del registro: cursos del catálogo, sus clases y los certificados válidos emitidos. */
export async function resumenPublico(): Promise<ResumenPublico> {
  const f = (await fila(
    `SELECT
       (SELECT COUNT(*) FROM cursos c WHERE ${EN_CATALOGO}) AS cursos,
       (SELECT COUNT(*) FROM clases cl JOIN modulos m ON m.id = cl.modulo_id JOIN cursos c ON c.id = m.curso_id WHERE ${EN_CATALOGO}) AS clases,
       (SELECT COUNT(*) FROM certificados WHERE estado = 'valido') AS certificados`,
  ))!;
  return { cursos: Number(f.cursos), clases: Number(f.clases), certificados: Number(f.certificados) };
}

// ─── Búsqueda ──────────────────────────────────────────────────────

/** Hasta `limite` sugerencias: primero cursos, luego temas (módulos) de los cursos del catálogo. */
export async function buscarSugerencias(texto: string, limite = 3): Promise<Sugerencia[]> {
  const q = normalizarBusqueda(texto.trim());
  if (q.length < 2) return [];
  const cursos = (await filas(`SELECT c.titulo, c.titulo_qu, c.titulo_en, c.slug FROM cursos c WHERE ${EN_CATALOGO} ORDER BY c.id`))
    .map((c) => ({ c, local: tituloLocal({ titulo: c.titulo, titulo_qu: c.titulo_qu, titulo_en: c.titulo_en }) }))
    .filter(({ c, local }) => normalizarBusqueda(`${c.titulo} · ${local.titulo}`).includes(q))
    .map(({ c, local }): Sugerencia => ({ tipo: 'curso', texto: local.titulo, lang: local.tituloLang, slug: c.slug }));
  const temas = (await filas(`SELECT m.titulo FROM modulos m JOIN cursos c ON c.id = m.curso_id WHERE ${EN_CATALOGO} ORDER BY c.id, m.numero`))
    .filter((m) => normalizarBusqueda(m.titulo).includes(q))
    .map((m): Sugerencia => ({ tipo: 'tema', texto: m.titulo, lang: 'es' }));
  // Sin repetir textos (dos cursos pueden llamarse igual).
  const vistos = new Set<string>();
  return [...cursos, ...temas]
    .filter((s) => !vistos.has(normalizarBusqueda(s.texto)) && vistos.add(normalizarBusqueda(s.texto)))
    .slice(0, limite);
}

// ─── Instructores y cursos ─────────────────────────────────────────

/** Instructores (canales de YouTube) de los cursos que ya existen. */
export async function listarInstructores(): Promise<string[]> {
  return (await filas('SELECT DISTINCT instructor FROM cursos ORDER BY instructor')).map((f) => f.instructor as string);
}

/** El instructor del último curso publicado por un administrador (o del último curso cargado): valor sugerido. */
export async function ultimoInstructor(): Promise<string> {
  const f = await fila('SELECT instructor FROM cursos ORDER BY creado_por IS NOT NULL DESC, id DESC LIMIT 1');
  return f?.instructor ?? '';
}

/** Color de portada que se muestra: el token de la categoría (tokens.css, un color por categoría y por tema).
    cursos.color sigue en la base (NOT NULL) pero ya no se usa en pantalla. */
const TOKEN_CATEGORIA: Record<Categoria, string> = {
  tecnologia: 'var(--cat-tecnologia)',
  diseno: 'var(--cat-diseno)',
  negocios: 'var(--cat-negocios)',
  'habilidades-blandas': 'var(--cat-habilidades)',
};
export function colorDeCategoria(categoria: Categoria): string {
  return TOKEN_CATEGORIA[categoria] ?? 'var(--indigo2)';
}

const COLOR_CATEGORIA: Record<Categoria, string> = {
  tecnologia: '#1E5E9E',
  diseno: '#2A2477',
  negocios: '#22766A',
  'habilidades-blandas': '#7A3A86',
};
const ICONO_CATEGORIA: Record<Categoria, IconoCurso> = {
  tecnologia: 'codigo',
  diseno: 'pluma',
  negocios: 'grafico',
  'habilidades-blandas': 'chat',
};

async function crearSlug(titulo: string, conexion: PoolConnection): Promise<string> {
  const base =
    normalizarBusqueda(titulo)
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 70) || 'curso';
  const usados = new Set(
    (await filas('SELECT slug FROM cursos WHERE slug = ? OR slug LIKE ?', [base, `${base}-%`], conexion)).map((f) => f.slug as string),
  );
  let slug = base;
  for (let n = 2; usados.has(slug); n++) slug = `${base}-${n}`;
  return slug;
}

/** Inserta el curso con sus módulos, clases (id = curso × 100 + posición) y evaluación, todo o nada. */
export async function crearCurso(datos: CursoNuevo, creadoPor: number): Promise<CursoPublicado> {
  const conexion = await db.getConnection();
  try {
    await conexion.beginTransaction();
    const categoria = (await filas('SELECT id FROM categorias WHERE slug = ?', [datos.categoria], conexion))[0];
    if (!categoria) throw new Error(`Categoría desconocida: ${datos.categoria}`);
    const slug = await crearSlug(datos.titulo, conexion);
    const resumen = datos.descripcion.length > 90 ? `${datos.descripcion.slice(0, 87).trimEnd()}…` : datos.descripcion;
    const curso = await ejecutar(
      `INSERT INTO cursos (slug, titulo, resumen, descripcion, categoria_id, nivel, horas, precio, etiqueta, color, icono,
                           imagen, instructor, requisitos, estado, fecha_publicacion, creado_por)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, 'nuevo', ?, ?, ?, ?, ?, 'publicado', ?, ?)`,
      [
        slug,
        datos.titulo,
        resumen,
        datos.descripcion,
        categoria.id,
        datos.nivel,
        datos.horas,
        COLOR_CATEGORIA[datos.categoria],
        ICONO_CATEGORIA[datos.categoria],
        datos.imagen,
        datos.instructor,
        datos.requisitos,
        datos.fechaPublicacion,
        creadoPor,
      ],
      conexion,
    );
    const cursoId = curso.insertId;
    let posicion = 0;
    for (const [i, m] of datos.modulos.entries()) {
      const modulo = await ejecutar('INSERT INTO modulos (curso_id, numero, titulo) VALUES (?, ?, ?)', [cursoId, i + 1, m.titulo], conexion);
      for (const [j, cl] of m.clases.entries()) {
        posicion++;
        await ejecutar(
          `INSERT INTO clases (id, modulo_id, posicion, codigo, titulo, duracion_min, video_youtube_id, documento)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [cursoId * 100 + posicion, modulo.insertId, posicion, `${i + 1}.${j + 1}`, cl.titulo, cl.duracionMin, cl.video, cl.documento],
          conexion,
        );
      }
    }
    const ev = datos.evaluacion;
    const evaluacion = await ejecutar(
      'INSERT INTO evaluaciones (curso_id, modulo_id, nota_minima, intentos, tiempo_min) VALUES (?, NULL, ?, ?, ?)',
      [cursoId, ev.notaMinima, ev.intentos, ev.tiempoMin],
      conexion,
    );
    for (const [i, p] of ev.preguntas.entries()) {
      const pregunta = await ejecutar(
        'INSERT INTO preguntas (evaluacion_id, numero, enunciado) VALUES (?, ?, ?)',
        [evaluacion.insertId, i + 1, p.enunciado],
        conexion,
      );
      for (const [k, texto] of p.opciones.entries()) {
        await ejecutar(
          'INSERT INTO opciones (pregunta_id, letra, texto, es_correcta) VALUES (?, ?, ?, ?)',
          [pregunta.insertId, 'ABCD'[k], texto, k === p.correcta],
          conexion,
        );
      }
    }
    await conexion.commit();
    return { ...datos, id: cursoId, slug, creadoPor, creadoEn: new Date() };
  } catch (e) {
    await conexion.rollback();
    throw e;
  } finally {
    conexion.release();
  }
}

// ─── Editar curso (admin) ──────────────────────────────────────────
// Mismo asistente de 4 pasos que Crear curso. Lo que ya existe en la base viaja con su id ("db-<id>" en el
// borrador) para actualizarlo en su lugar: así el avance, los intentos y los certificados siguen apuntando
// a las mismas filas. Reglas para no perder datos de estudiantes:
//   · una clase con avance (progreso_clases o vistas_video) no se quita; tampoco el módulo que la tiene;
//   · un módulo cuya evaluación tiene intentos no se quita;
//   · una pregunta de la evaluación final con respuestas no se quita (sí se puede corregir su texto).
// El slug no cambia (enlaces, QR y PDF); los títulos traducidos (titulo_en / titulo_qu) no se tocan.

export interface CursoParaEditar {
  id: number;
  slug: string;
  inscritos: number;
  borrador: {
    titulo: string;
    descripcion: string;
    categoria: Categoria;
    nivel: Nivel;
    horas: string;
    imagen: string | null;
    modulos: { id: string; titulo: string; clases: { id: string; titulo: string; duracionMin: string; video: string | null; documento: string | null }[] }[];
    evaluacion: { notaMinima: string; intentos: string; tiempoMin: string; preguntas: { id: string; enunciado: string; opciones: [string, string, string, string]; correcta: number | null }[] };
    instructor: string;
    requisitos: string;
    fechaPublicacion: string;
  };
}

export async function cursoParaEditar(slug: string): Promise<CursoParaEditar | null> {
  const c = (
    await filas(
      `SELECT c.id, c.slug, c.titulo, c.descripcion, cat.slug AS categoria, c.nivel, c.horas, c.imagen, c.instructor,
              c.requisitos, DATE_FORMAT(c.fecha_publicacion, '%Y-%m-%d') AS fecha,
              (SELECT COUNT(*) FROM inscripciones i WHERE i.curso_id = c.id) AS inscritos
       FROM cursos c JOIN categorias cat ON cat.id = c.categoria_id WHERE c.slug = ?`,
      [slug],
    )
  )[0];
  if (!c) return null;
  const mods = await filas('SELECT id, titulo FROM modulos WHERE curso_id = ? ORDER BY numero', [c.id]);
  const clases = await filas(
    `SELECT cl.id, cl.modulo_id, cl.titulo, cl.duracion_min, cl.video_youtube_id, cl.documento
     FROM clases cl JOIN modulos m ON m.id = cl.modulo_id WHERE m.curso_id = ? ORDER BY cl.posicion`,
    [c.id],
  );
  const ev = (await filas('SELECT id, nota_minima, intentos, tiempo_min FROM evaluaciones WHERE curso_id = ? AND modulo_id IS NULL', [c.id]))[0];
  const preguntas = ev ? await filas('SELECT id, enunciado FROM preguntas WHERE evaluacion_id = ? ORDER BY numero', [ev.id]) : [];
  const opciones = preguntas.length
    ? await filas(`SELECT pregunta_id, letra, texto, es_correcta FROM opciones WHERE pregunta_id IN (?) ORDER BY letra`, [preguntas.map((p) => p.id)])
    : [];
  return {
    id: c.id,
    slug: c.slug,
    inscritos: Number(c.inscritos),
    borrador: {
      titulo: c.titulo,
      descripcion: c.descripcion,
      categoria: c.categoria,
      nivel: c.nivel,
      horas: String(c.horas),
      imagen: c.imagen,
      modulos: mods.map((m) => ({
        id: `db-${m.id}`,
        titulo: m.titulo,
        clases: clases
          .filter((x) => x.modulo_id === m.id)
          .map((x) => ({
            id: `db-${x.id}`,
            titulo: x.titulo,
            duracionMin: String(x.duracion_min),
            video: `https://www.youtube.com/watch?v=${x.video_youtube_id}`,
            documento: x.documento,
          })),
      })),
      evaluacion: {
        notaMinima: String(ev?.nota_minima ?? 14),
        intentos: String(ev?.intentos ?? 3),
        tiempoMin: String(ev?.tiempo_min ?? 30),
        preguntas: preguntas.map((p) => {
          const ops = opciones.filter((o) => o.pregunta_id === p.id);
          const textos = ['A', 'B', 'C', 'D'].map((l) => ops.find((o) => o.letra === l)?.texto ?? '') as [string, string, string, string];
          const correcta = ['A', 'B', 'C', 'D'].findIndex((l) => ops.find((o) => o.letra === l)?.es_correcta);
          return { id: `db-${p.id}`, enunciado: p.enunciado, opciones: textos, correcta: correcta >= 0 ? correcta : null };
        }),
      },
      instructor: c.instructor,
      requisitos: c.requisitos ?? '',
      fechaPublicacion: c.fecha,
    },
  };
}

/** Fecha de publicación guardada (AAAA-MM-DD): al editar, una fecha que ya pasó se puede conservar. */
export async function fechaPublicacionDe(id: number): Promise<string | null> {
  return (await filas(`SELECT DATE_FORMAT(fecha_publicacion, '%Y-%m-%d') AS f FROM cursos WHERE id = ?`, [id]))[0]?.f ?? null;
}

export type ResultadoEdicion =
  | { estado: 'ok'; slug: string; titulo: string }
  | { estado: 'no-encontrado' }
  | { estado: 'con-avance'; motivo: 'clase' | 'modulo' | 'pregunta'; texto: string };

export async function actualizarCurso(id: number, datos: CursoNuevo): Promise<ResultadoEdicion> {
  const conexion = await db.getConnection();
  try {
    await conexion.beginTransaction();
    const actual = (await filas('SELECT id, slug, descripcion, resumen FROM cursos WHERE id = ? FOR UPDATE', [id], conexion))[0];
    if (!actual) {
      await conexion.rollback();
      return { estado: 'no-encontrado' };
    }
    const categoria = (await filas('SELECT id FROM categorias WHERE slug = ?', [datos.categoria], conexion))[0];
    if (!categoria) throw new Error(`Categoría desconocida: ${datos.categoria}`);

    const modsActuales = await filas('SELECT id, numero, titulo FROM modulos WHERE curso_id = ?', [id], conexion);
    const clasesActuales = await filas(
      `SELECT cl.id, cl.codigo, cl.titulo, cl.modulo_id,
              EXISTS (SELECT 1 FROM progreso_clases p WHERE p.clase_id = cl.id)
              OR EXISTS (SELECT 1 FROM vistas_video v WHERE v.clase_id = cl.id) AS con_avance
       FROM clases cl JOIN modulos m ON m.id = cl.modulo_id WHERE m.curso_id = ?`,
      [id],
      conexion,
    );
    const idsMod = new Set(modsActuales.map((m) => m.id as number));
    const idsClase = new Set(clasesActuales.map((x) => x.id as number));
    // Lo que llega con un id ajeno al curso se trata como nuevo (nunca se toca otro curso).
    for (const m of datos.modulos) {
      if (m.id !== undefined && !idsMod.has(m.id)) delete m.id;
      for (const x of m.clases) if (x.id !== undefined && !idsClase.has(x.id)) delete x.id;
    }
    const clasesQueQuedan = new Set(datos.modulos.flatMap((m) => m.clases.map((x) => x.id)).filter((x) => x !== undefined));
    const modulosQueQuedan = new Set(datos.modulos.map((m) => m.id).filter((x) => x !== undefined));

    // 1. Lo que se quita no puede tener avance de estudiantes.
    const claseConAvance = clasesActuales.find((x) => !clasesQueQuedan.has(x.id) && Number(x.con_avance));
    if (claseConAvance) {
      await conexion.rollback();
      return { estado: 'con-avance', motivo: 'clase', texto: `${claseConAvance.codigo} ${claseConAvance.titulo}` };
    }
    for (const m of modsActuales.filter((m) => !modulosQueQuedan.has(m.id))) {
      const intentos = await filas(
        'SELECT 1 FROM intentos_evaluacion i JOIN evaluaciones e ON e.id = i.evaluacion_id WHERE e.modulo_id = ? LIMIT 1',
        [m.id],
        conexion,
      );
      if (intentos.length) {
        await conexion.rollback();
        return { estado: 'con-avance', motivo: 'modulo', texto: `${m.numero}. ${m.titulo}` };
      }
    }
    const ev = (await filas('SELECT id FROM evaluaciones WHERE curso_id = ? AND modulo_id IS NULL', [id], conexion))[0];
    const pregsActuales = ev ? await filas('SELECT id, numero, enunciado FROM preguntas WHERE evaluacion_id = ?', [ev.id], conexion) : [];
    const idsPreg = new Set(pregsActuales.map((p) => p.id as number));
    for (const p of datos.evaluacion.preguntas) if (p.id !== undefined && !idsPreg.has(p.id)) delete p.id;
    const pregsQueQuedan = new Set(datos.evaluacion.preguntas.map((p) => p.id).filter((x) => x !== undefined));
    for (const p of pregsActuales.filter((p) => !pregsQueQuedan.has(p.id))) {
      if ((await filas('SELECT 1 FROM respuestas WHERE pregunta_id = ? LIMIT 1', [p.id], conexion)).length) {
        await conexion.rollback();
        return { estado: 'con-avance', motivo: 'pregunta', texto: `${p.numero}. ${p.enunciado}` };
      }
    }

    // 2. Datos del curso. El resumen solo se rehace si cambió la descripción (los del catálogo son a mano).
    const resumen =
      datos.descripcion === actual.descripcion
        ? actual.resumen
        : datos.descripcion.length > 90
          ? `${datos.descripcion.slice(0, 87).trimEnd()}…`
          : datos.descripcion;
    await ejecutar(
      `UPDATE cursos SET titulo = ?, resumen = ?, descripcion = ?, categoria_id = ?, nivel = ?, horas = ?, color = ?, icono = ?,
                         imagen = ?, instructor = ?, requisitos = ?, fecha_publicacion = ? WHERE id = ?`,
      [
        datos.titulo,
        resumen,
        datos.descripcion,
        categoria.id,
        datos.nivel,
        datos.horas,
        COLOR_CATEGORIA[datos.categoria],
        ICONO_CATEGORIA[datos.categoria],
        datos.imagen,
        datos.instructor,
        datos.requisitos,
        datos.fechaPublicacion,
        id,
      ],
      conexion,
    );

    // 3. Módulos: se apartan los números (único por curso) y se vuelven a poner en orden.
    await ejecutar('UPDATE modulos SET numero = numero + 100 WHERE curso_id = ?', [id], conexion);
    const idModulo: number[] = [];
    for (const [i, m] of datos.modulos.entries()) {
      if (m.id !== undefined) {
        await ejecutar('UPDATE modulos SET numero = ?, titulo = ? WHERE id = ?', [i + 1, m.titulo, m.id], conexion);
        idModulo.push(m.id);
      } else {
        idModulo.push((await ejecutar('INSERT INTO modulos (curso_id, numero, titulo) VALUES (?, ?, ?)', [id, i + 1, m.titulo], conexion)).insertId);
      }
    }

    // 4. Clases: primero se quitan las que ya no están (sin avance, revisado arriba); las nuevas toman un id
    //    libre del curso (curso × 100 + 1…99), así no chocan con las que se movieron de lugar.
    const quitar = clasesActuales.filter((x) => !clasesQueQuedan.has(x.id)).map((x) => x.id as number);
    if (quitar.length) await ejecutar('DELETE FROM clases WHERE id IN (?)', [quitar], conexion);
    const usados = new Set([...clasesQueQuedan] as number[]);
    let libre = id * 100;
    const siguienteLibre = () => {
      do libre++;
      while (usados.has(libre));
      usados.add(libre);
      return libre;
    };
    let posicion = 0;
    for (const [i, m] of datos.modulos.entries()) {
      for (const [j, cl] of m.clases.entries()) {
        posicion++;
        const valores = [idModulo[i], posicion, `${i + 1}.${j + 1}`, cl.titulo, cl.duracionMin, cl.video, cl.documento];
        if (cl.id !== undefined) {
          await ejecutar(
            `UPDATE clases SET modulo_id = ?, posicion = ?, codigo = ?, titulo = ?, duracion_min = ?, video_youtube_id = ?, documento = ?
             WHERE id = ?`,
            [...valores, cl.id],
            conexion,
          );
        } else {
          await ejecutar(
            `INSERT INTO clases (id, modulo_id, posicion, codigo, titulo, duracion_min, video_youtube_id, documento)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [siguienteLibre(), ...valores],
            conexion,
          );
        }
      }
    }
    // Los módulos que salieron ya no tienen clases (se movieron o se quitaron); su evaluación sin intentos se va con ellos.
    const modsQuitar = modsActuales.filter((m) => !modulosQueQuedan.has(m.id)).map((m) => m.id as number);
    if (modsQuitar.length) await ejecutar('DELETE FROM modulos WHERE id IN (?)', [modsQuitar], conexion);

    // 5. Evaluación final: reglas, preguntas (corregidas en su lugar) y opciones.
    const e = datos.evaluacion;
    let evaluacionId = ev?.id as number | undefined;
    if (evaluacionId) {
      await ejecutar('UPDATE evaluaciones SET nota_minima = ?, intentos = ?, tiempo_min = ? WHERE id = ?', [e.notaMinima, e.intentos, e.tiempoMin, evaluacionId], conexion);
    } else {
      evaluacionId = (
        await ejecutar('INSERT INTO evaluaciones (curso_id, modulo_id, nota_minima, intentos, tiempo_min) VALUES (?, NULL, ?, ?, ?)', [id, e.notaMinima, e.intentos, e.tiempoMin], conexion)
      ).insertId;
    }
    const pregsQuitar = pregsActuales.filter((p) => !pregsQueQuedan.has(p.id)).map((p) => p.id as number);
    if (pregsQuitar.length) await ejecutar('DELETE FROM preguntas WHERE id IN (?)', [pregsQuitar], conexion);
    await ejecutar('UPDATE preguntas SET numero = numero + 100 WHERE evaluacion_id = ?', [evaluacionId], conexion);
    for (const [i, p] of e.preguntas.entries()) {
      let preguntaId = p.id;
      if (preguntaId !== undefined) {
        await ejecutar('UPDATE preguntas SET numero = ?, enunciado = ? WHERE id = ?', [i + 1, p.enunciado, preguntaId], conexion);
      } else {
        preguntaId = (await ejecutar('INSERT INTO preguntas (evaluacion_id, numero, enunciado) VALUES (?, ?, ?)', [evaluacionId, i + 1, p.enunciado], conexion)).insertId;
      }
      for (const [k, texto] of p.opciones.entries()) {
        await ejecutar(
          `INSERT INTO opciones (pregunta_id, letra, texto, es_correcta) VALUES (?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE texto = VALUES(texto), es_correcta = VALUES(es_correcta)`,
          [preguntaId, 'ABCD'[k], texto, k === p.correcta],
          conexion,
        );
      }
    }
    await conexion.commit();
    return { estado: 'ok', slug: actual.slug, titulo: datos.titulo };
  } catch (e) {
    await conexion.rollback();
    throw e;
  } finally {
    conexion.release();
  }
}

// ─── Clase ─────────────────────────────────────────────────────────
// En MySQL: clases, progreso_clases y vistas_video (db/08).
// Avance en orden (db/08): una clase está abierta si es la primera del curso, si ya está completada o si la
// anterior está completada; la primera de un módulo exige además aprobada la evaluación del módulo anterior
// (si ese módulo tiene evaluación). Así se respetan los avances que ya existían (lo completado sigue abierto).
// Completar exige haber visto al menos el 70 % del video (segundos realmente vistos, revisado aquí).

/** Porcentaje del video que hay que ver para poder completar la clase. */
export const VIDEO_MINIMO = 70;

/** Por qué una clase está bloqueada: falta completar la anterior o aprobar la evaluación del módulo anterior. */
export type Bloqueo = { tipo: 'clase'; id: number; codigo: string } | { tipo: 'modulo'; id: number; numero: number };

export interface VideoVisto {
  youtubeId: string;
  /** Segundos realmente vistos (sin contar lo adelantado), duración usada y porcentaje (0–100). */
  segundos: number;
  duracion: number;
  porcentaje: number;
}

export interface ClaseVista {
  curso: { id: number; slug: string; titulo: string; tituloLang: Idioma };
  modulo: { id: number; numero: number; titulo: string };
  clase: Clase & { descripcion: string };
  /** Clases vecinas, solo si están abiertas (botones Anterior / Siguiente y Ctrl+← / Ctrl+→). */
  anterior: Clase | null;
  siguiente: Clase | null;
  completada: boolean;
  /** El video se ve embebido desde YouTube (con sus subtítulos); no se descarga. */
  video: VideoVisto;
  /** Vista previa del administrador: ve todas las clases, sin avance ni "Marcar como completada". */
  vistaPrevia: boolean;
}

export interface EvaluacionModuloIndice {
  existe: boolean;
  estado: 'bloqueada' | 'pendiente' | 'aprobada';
  nota: number | null;
}

export interface ClaseIndice extends Clase {
  completada: boolean;
  abierta: boolean;
  bloqueo: Bloqueo | null;
}

export interface IndiceCurso {
  modulos: { id: number; numero: number; titulo: string; completado: boolean; clases: ClaseIndice[]; evaluacion: EvaluacionModuloIndice }[];
  completadas: number;
  total: number;
  porcentaje: number;
  /** `existe`: el curso ya tiene evaluación con preguntas (si no, nunca se habilita). */
  evaluacion: {
    existe: boolean;
    habilitada: boolean;
    aprobada: boolean;
    intentosUsados: number;
    intentosMax: number;
    /** Evaluaciones de módulo aún sin aprobar (la final espera a que estén todas). */
    modulosPendientes: number;
  };
  /** Act. 26: qué falta para el certificado («Te faltan 10 clases y la evaluación»), con los mismos datos que
   *  Mis certificados (/api/mis-cursos → avanceEnCurso). null en la vista previa del administrador. */
  certificado: Pick<Avance, 'completadas' | 'total' | 'aprobado' | 'sinIntentos' | 'moduloPendiente'> | null;
  vistaPrevia: boolean;
}

interface ClaseHallada {
  curso: Curso;
  modulo: Modulo;
  clase: Clase;
  lista: Clase[];
  youtubeId: string;
}

async function buscarClase(claseId: number): Promise<ClaseHallada | null> {
  const f = await fila(
    `SELECT m.curso_id, cl.video_youtube_id FROM clases cl JOIN modulos m ON m.id = cl.modulo_id JOIN cursos c ON c.id = m.curso_id
      WHERE cl.id = ? AND ${VISIBLE}`,
    [claseId],
  );
  if (!f) return null;
  const curso = await cursoPorId(f.curso_id);
  if (!curso) return null;
  for (const modulo of curso.modulos) {
    const clase = modulo.clases.find((c) => c.id === claseId);
    if (clase) return { curso, modulo, clase, lista: clasesDe(curso), youtubeId: f.video_youtube_id };
  }
  return null;
}

async function estaInscrito(usuarioId: number, cursoId: number): Promise<boolean> {
  return (await fila('SELECT 1 FROM inscripciones WHERE usuario_id = ? AND curso_id = ?', [usuarioId, cursoId])) !== null;
}

/** Ids de las clases de ese curso que el estudiante ya completó. */
async function completadasEn(usuarioId: number, cursoId: number): Promise<Set<number>> {
  const lista = await filas(
    `SELECT p.clase_id FROM progreso_clases p JOIN clases cl ON cl.id = p.clase_id JOIN modulos m ON m.id = cl.modulo_id
      WHERE p.usuario_id = ? AND m.curso_id = ?`,
    [usuarioId, cursoId],
  );
  return new Set(lista.map((f) => f.clase_id as number));
}

interface EvaluacionDeModulo {
  notaMinima: number;
  mejor: number | null;
  aprobado: boolean;
}

/** Lo que hizo el estudiante en un curso: clases completadas, evaluaciones de módulo y qué clases están abiertas. */
interface AvanceInterno {
  hechas: Set<number>;
  /** Por modulos.id, solo los módulos cuya evaluación tiene preguntas. */
  evaluaciones: Map<number, EvaluacionDeModulo>;
  /** Por clase: null = abierta; si no, por qué está bloqueada. */
  bloqueos: Map<number, Bloqueo | null>;
}

async function avanceInterno(usuarioId: number, curso: Curso): Promise<AvanceInterno> {
  const hechas = await completadasEn(usuarioId, curso.id);
  const lista = await filas(
    `SELECT e.modulo_id, e.nota_minima,
            (SELECT MAX(ie.nota) FROM intentos_evaluacion ie
              WHERE ie.evaluacion_id = e.id AND ie.usuario_id = ? AND ie.enviado_en IS NOT NULL) AS mejor
       FROM evaluaciones e
      WHERE e.curso_id = ? AND e.modulo_id IS NOT NULL AND EXISTS (SELECT 1 FROM preguntas p WHERE p.evaluacion_id = e.id)`,
    [usuarioId, curso.id],
  );
  const evaluaciones = new Map<number, EvaluacionDeModulo>(
    lista.map((f) => {
      const mejor = f.mejor === null ? null : Number(f.mejor);
      return [f.modulo_id as number, { notaMinima: f.nota_minima, mejor, aprobado: mejor !== null && mejor >= f.nota_minima }];
    }),
  );
  const bloqueos = new Map<number, Bloqueo | null>();
  let previa: { clase: Clase; modulo: Modulo } | null = null;
  for (const modulo of curso.modulos) {
    for (const clase of modulo.clases) {
      let bloqueo: Bloqueo | null = null;
      if (previa && !hechas.has(clase.id)) {
        const evAnterior = previa.modulo.id !== modulo.id ? evaluaciones.get(previa.modulo.id) : undefined;
        if (!hechas.has(previa.clase.id)) bloqueo = { tipo: 'clase', id: previa.clase.id, codigo: previa.clase.codigo };
        else if (evAnterior && !evAnterior.aprobado) bloqueo = { tipo: 'modulo', id: previa.modulo.id, numero: previa.modulo.numero };
      }
      bloqueos.set(clase.id, bloqueo);
      previa = { clase, modulo };
    }
  }
  return { hechas, evaluaciones, bloqueos };
}

/** La clase que le toca: la primera abierta sin completar (null si no queda ninguna abierta). */
function claseQueToca(curso: Curso, a: AvanceInterno): Clase | null {
  return clasesDe(curso).find((c) => !a.hechas.has(c.id) && a.bloqueos.get(c.id) === null) ?? null;
}

/** Lo que le toca hacer: la clase abierta sin completar o, si no hay, la evaluación de módulo que la bloquea. */
function queToca(curso: Curso, a: AvanceInterno, bloqueo: Bloqueo): { tipo: 'clase'; id: number; codigo: string } | { tipo: 'modulo'; id: number; numero: number } {
  if (bloqueo.tipo === 'modulo') return bloqueo;
  const c = claseQueToca(curso, a);
  if (c) return { tipo: 'clase', id: c.id, codigo: c.codigo };
  const pendiente = curso.modulos.find((m) => a.evaluaciones.get(m.id)?.aprobado === false && m.clases.every((x) => a.hechas.has(x.id)));
  return pendiente ? { tipo: 'modulo', id: pendiente.id, numero: pendiente.numero } : bloqueo;
}

/** Avance del video de una clase (0 si aún no lo mira). */
async function videoVisto(usuarioId: number, claseId: number, youtubeId: string, duracionMin: number): Promise<VideoVisto> {
  const f = await fila('SELECT duracion_seg, segundos_vistos FROM vistas_video WHERE usuario_id = ? AND clase_id = ?', [usuarioId, claseId]);
  const duracion = Number(f?.duracion_seg) || duracionMin * 60;
  const segundos = Number(f?.segundos_vistos ?? 0);
  return { youtubeId, segundos, duracion, porcentaje: porcentajeVideo(segundos, duracion) };
}

const porcentajeVideo = (segundos: number, duracion: number) => (duracion > 0 ? Math.min(100, Math.floor((segundos / duracion) * 100)) : 0);

export type ResultadoClase =
  | { estado: 'ok'; vista: ClaseVista }
  | { estado: 'no-encontrada' }
  | { estado: 'no-inscrito'; curso: { slug: string; titulo: string; tituloLang: Idioma } }
  /** Bloqueada (entró por la URL): por qué, y la clase o la evaluación que le toca. */
  | {
      estado: 'bloqueada';
      curso: { id: number; slug: string; titulo: string; tituloLang: Idioma };
      clase: { codigo: string; titulo: string };
      bloqueo: Bloqueo;
      toca: { tipo: 'clase'; id: number; codigo: string } | { tipo: 'modulo'; id: number; numero: number };
      /** Cuánto falta para llegar a ella: clases sin completar antes de esta y evaluaciones de módulo sin aprobar. */
      faltan: { clases: number; evaluaciones: number; notaMinima: number };
    };

/**
 * La clase para un estudiante. Si está inscrito y abierta, la marca como última vista
 * ("Continuar" de Mis cursos lleva aquí). El administrador la ve en vista previa (todas abiertas, sin avance).
 */
export async function claseParaEstudiante(usuarioId: number, claseId: number, rol: Rol = 'estudiante'): Promise<ResultadoClase> {
  const hallada = await buscarClase(claseId);
  if (!hallada) return { estado: 'no-encontrada' };
  const { curso, modulo, clase, lista, youtubeId } = hallada;
  const local = tituloDeCurso(curso);
  const datosCurso = { id: curso.id, slug: curso.slug, titulo: local.titulo, tituloLang: local.tituloLang };
  const i = lista.findIndex((c) => c.id === clase.id);
  const vista = (extra: Pick<ClaseVista, 'anterior' | 'siguiente' | 'completada' | 'video' | 'vistaPrevia'>): ResultadoClase => ({
    estado: 'ok',
    vista: {
      curso: datosCurso,
      modulo: { id: modulo.id, numero: modulo.numero, titulo: modulo.titulo },
      clase: {
        ...clase,
        descripcion: t(idiomaInterfaz(), 'clase.descripcion', { codigo: clase.codigo, curso: local.titulo, modulo: modulo.titulo, instructor: curso.instructor.nombre }),
      },
      ...extra,
    },
  });
  if (rol === 'admin') {
    const duracion = clase.duracionMin * 60;
    return vista({
      anterior: lista[i - 1] ?? null,
      siguiente: lista[i + 1] ?? null,
      completada: false,
      video: { youtubeId, segundos: 0, duracion, porcentaje: 0 },
      vistaPrevia: true,
    });
  }
  if (!(await estaInscrito(usuarioId, curso.id))) return { estado: 'no-inscrito', curso: { slug: curso.slug, titulo: local.titulo, tituloLang: local.tituloLang } };
  const avance = await avanceInterno(usuarioId, curso);
  const bloqueo = avance.bloqueos.get(clase.id) ?? null;
  if (bloqueo) {
    const previas = lista.slice(0, i);
    const modulosPrevios = curso.modulos.filter((m) => m.numero < hallada.modulo.numero);
    const evaluacionesPendientes = modulosPrevios.map((m) => avance.evaluaciones.get(m.id)).filter((e) => e && !e.aprobado);
    const faltan = {
      clases: previas.filter((c) => !avance.hechas.has(c.id)).length,
      evaluaciones: evaluacionesPendientes.length,
      notaMinima: evaluacionesPendientes[0]?.notaMinima ?? 13,
    };
    return { estado: 'bloqueada', curso: datosCurso, clase: { codigo: clase.codigo, titulo: clase.titulo }, bloqueo, toca: queToca(curso, avance, bloqueo), faltan };
  }
  await ejecutar('UPDATE inscripciones SET ultima_clase_id = ?, ultimo_acceso = NOW() WHERE usuario_id = ? AND curso_id = ?', [
    clase.id,
    usuarioId,
    curso.id,
  ]);
  const abierta = (c: Clase | undefined) => (c && avance.bloqueos.get(c.id) === null ? c : null);
  return vista({
    anterior: abierta(lista[i - 1]),
    siguiente: abierta(lista[i + 1]),
    completada: avance.hechas.has(clase.id),
    video: await videoVisto(usuarioId, clase.id, youtubeId, clase.duracionMin),
    vistaPrevia: false,
  });
}

/** Id de la evaluación final del curso (modulo_id NULL); null si el curso no tiene evaluación. */
async function evaluacionFinalId(cursoId: number): Promise<number | null> {
  const f = await fila('SELECT id FROM evaluaciones WHERE curso_id = ? AND modulo_id IS NULL', [cursoId]);
  return f ? (f.id as number) : null;
}

/** Intentos enviados del estudiante en una evaluación. */
async function intentosEnviados(usuarioId: number, evaluacionId: number | null): Promise<number> {
  if (evaluacionId === null) return 0;
  const f = await fila('SELECT COUNT(*) AS n FROM intentos_evaluacion WHERE usuario_id = ? AND evaluacion_id = ? AND enviado_en IS NOT NULL', [
    usuarioId,
    evaluacionId,
  ]);
  return Number(f?.n ?? 0);
}

/** Índice del curso con lo que completó el estudiante (null si no está inscrito). El admin: todo abierto, sin avance. */
export async function indiceDelCurso(usuarioId: number, cursoId: number, rol: Rol = 'estudiante'): Promise<IndiceCurso | null> {
  const curso = await cursoPorId(cursoId);
  if (!curso) return null;
  if (rol === 'admin') {
    const conEvaluacion = new Set(
      (await filas('SELECT e.modulo_id FROM evaluaciones e WHERE e.curso_id = ? AND e.modulo_id IS NOT NULL AND EXISTS (SELECT 1 FROM preguntas p WHERE p.evaluacion_id = e.id)', [cursoId])).map(
        (f) => f.modulo_id as number,
      ),
    );
    return {
      modulos: curso.modulos.map((m) => ({
        id: m.id,
        numero: m.numero,
        titulo: m.titulo,
        completado: false,
        clases: m.clases.map((c) => ({ ...c, completada: false, abierta: true, bloqueo: null })),
        evaluacion: { existe: conEvaluacion.has(m.id), estado: 'bloqueada', nota: null },
      })),
      completadas: 0,
      total: curso.totalClases,
      porcentaje: 0,
      evaluacion: { existe: curso.tieneEvaluacion, habilitada: false, aprobada: false, intentosUsados: 0, intentosMax: curso.evaluacion.intentos, modulosPendientes: 0 },
      certificado: null,
      vistaPrevia: true,
    };
  }
  const avance = await avanceEnCurso(usuarioId, cursoId);
  if (!avance) return null;
  const a = await avanceInterno(usuarioId, curso);
  const modulos = curso.modulos.map((m) => {
    const completado = m.clases.every((c) => a.hechas.has(c.id));
    const ev = a.evaluaciones.get(m.id);
    const evaluacion: EvaluacionModuloIndice = ev
      ? { existe: true, estado: ev.aprobado ? 'aprobada' : completado ? 'pendiente' : 'bloqueada', nota: ev.mejor }
      : { existe: false, estado: 'bloqueada', nota: null };
    return {
      id: m.id,
      numero: m.numero,
      titulo: m.titulo,
      completado,
      clases: m.clases.map((c) => {
        const bloqueo = a.bloqueos.get(c.id) ?? null;
        return { ...c, completada: a.hechas.has(c.id), abierta: bloqueo === null, bloqueo };
      }),
      evaluacion,
    };
  });
  return {
    modulos,
    completadas: avance.completadas,
    total: avance.total,
    porcentaje: avance.porcentaje,
    evaluacion: {
      existe: curso.tieneEvaluacion,
      habilitada: avance.evaluacionHabilitada || (avance.sinIntentos && avance.completadas >= avance.total),
      aprobada: avance.aprobado,
      intentosUsados: await intentosEnviados(usuarioId, await evaluacionFinalId(cursoId)),
      intentosMax: curso.evaluacion.intentos,
      modulosPendientes: [...a.evaluaciones.values()].filter((e) => !e.aprobado).length,
    },
    certificado: {
      completadas: avance.completadas,
      total: avance.total,
      aprobado: avance.aprobado,
      sinIntentos: avance.sinIntentos,
      moduloPendiente: avance.moduloPendiente,
    },
    vistaPrevia: false,
  };
}

// ─── Video visto (YouTube IFrame Player API) ───────────────────────
// El navegador manda los tramos que se reprodujeron de verdad ([desde, hasta] en segundos; lo adelantado no
// cuenta). Aquí se unen con lo ya guardado y se revisa que sea posible: no se aceptan más segundos nuevos que
// el tiempo real transcurrido desde el último aviso × 2 (velocidad máxima de YouTube) + un margen.

const MAX_TRAMOS = 400;
const MARGEN_VIDEO_S = 15;

type Tramo = [number, number];

/** Tramos válidos del cuerpo (números, ordenados, dentro de la duración). null si el formato no sirve. */
function leerTramos(valor: unknown, duracion: number): Tramo[] | null {
  if (!Array.isArray(valor) || valor.length > MAX_TRAMOS) return null;
  const tramos: Tramo[] = [];
  for (const t of valor) {
    if (!Array.isArray(t) || t.length !== 2) return null;
    const a = Number(t[0]);
    const b = Number(t[1]);
    if (!Number.isFinite(a) || !Number.isFinite(b) || a < 0 || b <= a) return null;
    tramos.push([Math.max(0, a), Math.min(b, duracion + 2)]);
  }
  return tramos;
}

/** Une tramos que se tocan o se pisan (con 1 s de tolerancia). */
function unirTramos(tramos: Tramo[]): Tramo[] {
  const orden = [...tramos].filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0]);
  const unidos: Tramo[] = [];
  for (const [a, b] of orden) {
    const ultimo = unidos.at(-1);
    if (ultimo && a <= ultimo[1] + 1) ultimo[1] = Math.max(ultimo[1], b);
    else unidos.push([a, b]);
  }
  return unidos.map(([a, b]) => [Math.round(a * 10) / 10, Math.round(b * 10) / 10]);
}

const sumaTramos = (tramos: Tramo[]) => Math.round(tramos.reduce((s, [a, b]) => s + (b - a), 0));

/** Duración aceptada: la que informa el reproductor si es razonable frente a la de la base; si no, la de la base. */
function duracionAceptada(informada: unknown, duracionMin: number): number {
  const base = Math.max(60, duracionMin * 60);
  const d = Math.round(Number(informada));
  return Number.isFinite(d) && d >= base * 0.3 && d <= base * 3 + 120 ? d : base;
}

/** Guarda lo visto del video. 'no-plausible': más segundos nuevos que el tiempo transcurrido (no se guardan). */
export async function registrarVistaVideo(
  usuarioId: number,
  claseId: number,
  duracionInformada: unknown,
  tramosCuerpo: unknown,
): Promise<{ estado: 'ok' | 'no-plausible'; segundos: number; duracion: number; porcentaje: number } | { estado: 'no-encontrada' | 'no-inscrito' | 'invalida' }> {
  const hallada = await buscarClase(claseId);
  if (!hallada) return { estado: 'no-encontrada' };
  if (!(await estaInscrito(usuarioId, hallada.curso.id))) return { estado: 'no-inscrito' };
  const previa = await fila('SELECT duracion_seg, segmentos, segundos_vistos, actualizado_en FROM vistas_video WHERE usuario_id = ? AND clase_id = ?', [
    usuarioId,
    claseId,
  ]);
  const duracion = Number(previa?.duracion_seg) || duracionAceptada(duracionInformada, hallada.clase.duracionMin);
  const nuevos = leerTramos(tramosCuerpo, duracion);
  if (!nuevos) return { estado: 'invalida' };
  const viejos: Tramo[] = previa ? (typeof previa.segmentos === 'string' ? JSON.parse(previa.segmentos) : previa.segmentos) : [];
  const unidos = unirTramos([...viejos, ...nuevos]);
  const segundos = Math.min(duracion, sumaTramos(unidos));
  const antes = Number(previa?.segundos_vistos ?? 0);
  const transcurrido = previa ? (Date.now() - (previa.actualizado_en as Date).getTime()) / 1000 : 0;
  if (segundos - antes > transcurrido * 2 + MARGEN_VIDEO_S) {
    // Primera vez: se guarda la fila vacía para que empiece a correr el reloj (el reintento sí podrá sumar).
    if (!previa) {
      await ejecutar('INSERT IGNORE INTO vistas_video (usuario_id, clase_id, duracion_seg, segmentos, segundos_vistos) VALUES (?, ?, ?, ?, 0)', [
        usuarioId,
        claseId,
        duracion,
        '[]',
      ]);
    }
    return { estado: 'no-plausible', segundos: antes, duracion, porcentaje: porcentajeVideo(antes, duracion) };
  }
  await ejecutar(
    `INSERT INTO vistas_video (usuario_id, clase_id, duracion_seg, segmentos, segundos_vistos) VALUES (?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE segmentos = VALUES(segmentos), segundos_vistos = VALUES(segundos_vistos), actualizado_en = CURRENT_TIMESTAMP(3)`,
    [usuarioId, claseId, duracion, JSON.stringify(unidos), segundos],
  );
  return { estado: 'ok', segundos, duracion, porcentaje: porcentajeVideo(segundos, duracion) };
}

// ─── Completar y desmarcar ─────────────────────────────────────────

/** La siguiente clase abierta sin completar después de `claseId` (si no hay, la primera abierta pendiente). */
function siguienteAbierta(curso: Curso, a: AvanceInterno, claseId: number): Clase | null {
  const lista = clasesDe(curso);
  const i = lista.findIndex((c) => c.id === claseId);
  const libre = (c: Clase) => !a.hechas.has(c.id) && a.bloqueos.get(c.id) === null;
  return lista.slice(i + 1).find(libre) ?? lista.find(libre) ?? null;
}

/**
 * Marca la clase como completada (no se duplica: clave primaria usuario + clase).
 * Exige que esté abierta y el 70 % del video visto. `tramos` (opcional): lo visto que llega con la cola sin red.
 * `deshacer`: token de 8 s para volver atrás (solo si recién se marcó).
 */
export async function marcarCompletada(
  usuarioId: number,
  claseId: number,
  video?: { duracion?: unknown; tramos?: unknown },
): Promise<
  | { estado: 'ok'; cursoId: number; indice: IndiceCurso; siguiente: Clase | null; deshacer: string | null }
  | { estado: 'no-encontrada' | 'no-inscrito' }
  | { estado: 'bloqueada'; bloqueo: Bloqueo }
  | { estado: 'video-incompleto'; porcentaje: number }
> {
  const hallada = await buscarClase(claseId);
  if (!hallada) return { estado: 'no-encontrada' };
  const { curso } = hallada;
  if (!(await estaInscrito(usuarioId, curso.id))) return { estado: 'no-inscrito' };
  let a = await avanceInterno(usuarioId, curso);
  let deshacer: string | null = null;
  if (!a.hechas.has(claseId)) {
    const bloqueo = a.bloqueos.get(claseId) ?? null;
    if (bloqueo) return { estado: 'bloqueada', bloqueo };
    if (video?.tramos !== undefined) await registrarVistaVideo(usuarioId, claseId, video.duracion, video.tramos);
    const visto = await videoVisto(usuarioId, claseId, hallada.youtubeId, hallada.clase.duracionMin);
    if (visto.porcentaje < VIDEO_MINIMO) return { estado: 'video-incompleto', porcentaje: visto.porcentaje };
    const r = await ejecutar('INSERT IGNORE INTO progreso_clases (usuario_id, clase_id) VALUES (?, ?)', [usuarioId, claseId]);
    if (r.affectedRows === 1) deshacer = await crearDeshacer(usuarioId, 'completar', { claseId });
    a = await avanceInterno(usuarioId, curso);
  }
  await ejecutar('UPDATE inscripciones SET ultimo_acceso = NOW() WHERE usuario_id = ? AND curso_id = ?', [usuarioId, curso.id]);
  return { estado: 'ok', cursoId: curso.id, indice: (await indiceDelCurso(usuarioId, curso.id))!, siguiente: siguienteAbierta(curso, a, claseId), deshacer };
}

/** Desmarca una clase completada (con "Deshacer"). No se puede si ya aprobó el curso (el certificado exige el 100 %). */
export async function desmarcarClase(
  usuarioId: number,
  claseId: number,
): Promise<{ estado: 'ok'; cursoId: number; indice: IndiceCurso; deshacer: string | null } | { estado: 'no-encontrada' | 'no-inscrito' | 'aprobado' }> {
  const hallada = await buscarClase(claseId);
  if (!hallada) return { estado: 'no-encontrada' };
  const avance = await avanceEnCurso(usuarioId, hallada.curso.id);
  if (!avance) return { estado: 'no-inscrito' };
  if (avance.aprobado) return { estado: 'aprobado' };
  const previa = await fila('SELECT completada_en FROM progreso_clases WHERE usuario_id = ? AND clase_id = ?', [usuarioId, claseId]);
  let deshacer: string | null = null;
  if (previa) {
    const r = await ejecutar('DELETE FROM progreso_clases WHERE usuario_id = ? AND clase_id = ?', [usuarioId, claseId]);
    if (r.affectedRows === 1) deshacer = await crearDeshacer(usuarioId, 'desmarcar', { claseId, completadaEn: (previa.completada_en as Date).toISOString() });
  }
  return { estado: 'ok', cursoId: hallada.curso.id, indice: (await indiceDelCurso(usuarioId, hallada.curso.id))!, deshacer };
}

// ─── Deshacer (control y libertad del usuario) ─────────────────────
// Cada acción reversible guarda aquí cómo volver atrás. El navegador recibe un token aleatorio (en la base solo
// su SHA-256), válido unos segundos más que el aviso de 8 s y solo para quien hizo la acción. Se usa una vez.

export const DESHACER_MS = 8000;
const MARGEN_DESHACER_MS = 4000;

export type TipoDeshacer = 'completar' | 'desmarcar' | 'salir' | 'desactivar' | 'activar' | 'anular' | 'deshabilitar' | 'nombre';

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

async function crearDeshacer(usuarioId: number, tipo: TipoDeshacer, datos: Record<string, unknown>): Promise<string> {
  const token = randomBytes(24).toString('base64url');
  await ejecutar('DELETE FROM acciones_deshacer WHERE expira_en < NOW(3)');
  await ejecutar('INSERT INTO acciones_deshacer (token, usuario_id, tipo, datos, expira_en) VALUES (?, ?, ?, ?, ?)', [
    hashToken(token),
    usuarioId,
    tipo,
    JSON.stringify(datos),
    new Date(Date.now() + DESHACER_MS + MARGEN_DESHACER_MS),
  ]);
  return token;
}

/** Vuelve atrás la acción del token (si es de esta persona y no venció). */
export async function deshacerAccion(
  usuarioId: number,
  token: string,
): Promise<{ estado: 'ok'; tipo: TipoDeshacer; datos: Record<string, unknown> } | { estado: 'vencido' }> {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return { estado: 'vencido' };
  const id = hashToken(token);
  const f = await fila('SELECT tipo, datos FROM acciones_deshacer WHERE token = ? AND usuario_id = ? AND expira_en >= NOW(3)', [id, usuarioId]);
  if (!f) return { estado: 'vencido' };
  // Se borra primero: si llegan dos "Deshacer" a la vez, solo uno lo aplica.
  const r = await ejecutar('DELETE FROM acciones_deshacer WHERE token = ?', [id]);
  if (r.affectedRows === 0) return { estado: 'vencido' };
  const tipo = f.tipo as TipoDeshacer;
  const datos = (typeof f.datos === 'string' ? JSON.parse(f.datos) : f.datos) as Record<string, unknown>;
  switch (tipo) {
    case 'completar':
      await ejecutar('DELETE FROM progreso_clases WHERE usuario_id = ? AND clase_id = ?', [usuarioId, Number(datos.claseId)]);
      break;
    case 'desmarcar':
      await ejecutar('INSERT IGNORE INTO progreso_clases (usuario_id, clase_id, completada_en) VALUES (?, ?, ?)', [
        usuarioId,
        Number(datos.claseId),
        new Date(String(datos.completadaEn)),
      ]);
      break;
    case 'salir':
      await ejecutar(
        'INSERT IGNORE INTO inscripciones (usuario_id, curso_id, inscrito_en, ultima_clase_id, ultimo_acceso) VALUES (?, ?, ?, ?, ?)',
        [usuarioId, Number(datos.cursoId), new Date(String(datos.inscritoEn)), (datos.ultimaClaseId as number | null) ?? null, datos.ultimoAcceso ? new Date(String(datos.ultimoAcceso)) : null],
      );
      break;
    case 'desactivar':
      await ejecutar("UPDATE usuarios SET activo = TRUE WHERE id = ? AND rol = 'estudiante'", [Number(datos.usuarioId)]);
      break;
    case 'activar':
      await ejecutar("UPDATE usuarios SET activo = FALSE WHERE id = ? AND rol = 'estudiante'", [Number(datos.usuarioId)]);
      await ejecutar('DELETE FROM sesiones WHERE usuario_id = ?', [Number(datos.usuarioId)]);
      break;
    case 'deshabilitar':
      await ejecutar("UPDATE cursos SET estado = 'publicado' WHERE id = ? AND estado = 'borrador'", [Number(datos.cursoId)]);
      break;
    case 'nombre':
      await ejecutar("UPDATE usuarios SET nombre = ? WHERE id = ? AND rol = 'estudiante'", [String(datos.nombre), Number(datos.usuarioId)]);
      break;
    case 'anular':
      await ejecutar("UPDATE certificados SET estado = 'valido', motivo = NULL, anulado_por = NULL, anulado_en = NULL WHERE codigo = ? AND estado = 'anulado'", [
        String(datos.codigo),
      ]);
      break;
  }
  return { estado: 'ok', tipo, datos };
}

/** Salir de un curso: se borra la inscripción (el avance de las clases se conserva). No si ya lo aprobó. */
export async function salirDelCurso(
  usuarioId: number,
  cursoId: number,
): Promise<{ estado: 'ok'; deshacer: string } | { estado: 'no-inscrito' | 'aprobado' }> {
  const avance = await avanceEnCurso(usuarioId, cursoId);
  if (!avance) return { estado: 'no-inscrito' };
  if (avance.aprobado) return { estado: 'aprobado' };
  const f = await fila('SELECT inscrito_en, ultima_clase_id, ultimo_acceso FROM inscripciones WHERE usuario_id = ? AND curso_id = ?', [usuarioId, cursoId]);
  if (!f) return { estado: 'no-inscrito' };
  const r = await ejecutar('DELETE FROM inscripciones WHERE usuario_id = ? AND curso_id = ?', [usuarioId, cursoId]);
  if (r.affectedRows === 0) return { estado: 'no-inscrito' };
  const deshacer = await crearDeshacer(usuarioId, 'salir', {
    cursoId,
    inscritoEn: (f.inscrito_en as Date).toISOString(),
    ultimaClaseId: f.ultima_clase_id,
    ultimoAcceso: f.ultimo_acceso ? (f.ultimo_acceso as Date).toISOString() : null,
  });
  return { estado: 'ok', deshacer };
}

// ─── Evaluación ────────────────────────────────────────────────────
// Final (modulo_id NULL): nota mínima 14/20, 3 intentos, vale la mejor nota; se habilita con el 100 % de las
// clases y todas las evaluaciones de módulo aprobadas (CLAUDE.md §8).
// Módulo (db/07): nota mínima 13/20 (2 de 3), intentos sin límite (intentos = 0); se habilita al ver todas las
// clases del módulo y aprobarla desbloquea el siguiente módulo.
// Las dos (db/08): una pregunta a la vez, tiempo_pregunta_seg (60 s) por pregunta controlado aquí (recargar no
// reinicia el reloj; lo vencido queda sin responder y pasa sola), sin volver atrás (una respuesta confirmada no
// cambia) y orden de preguntas y opciones al azar en cada intento (intentos_evaluacion.orden).

export type EstadoEvaluacion =
  | 'disponible'
  | 'no-encontrada'
  | 'no-inscrito'
  | 'bloqueada'
  /** Final: faltan evaluaciones de módulo por aprobar. */
  | 'modulos-pendientes'
  | 'aprobada'
  | 'sin-intentos'
  /** El curso aún no tiene evaluación (sin preguntas cargadas). */
  | 'sin-evaluacion';

/** Curso en las pantallas de Evaluación y Resultado: título en el idioma elegido y su lang (es contenido, no interfaz). */
export interface CursoBreve {
  id: number;
  slug: string;
  titulo: string;
  tituloLang: Idioma;
}

export interface ModuloBreve {
  id: number;
  numero: number;
  titulo: string;
}

export interface ResumenEvaluacion {
  estado: EstadoEvaluacion;
  curso: CursoBreve | null;
  /** null = evaluación final. */
  modulo: ModuloBreve | null;
  /** Clases vistas del curso (final) o del módulo. */
  completadas: number;
  total: number;
  intentosUsados: number;
  /** 0 = sin límite (evaluaciones de módulo). */
  intentosMax: number;
  notaMinima: number;
  /** Las dos reglas del curso, para que "Antes de empezar" diga cuál es cuál: final 14/20, módulos 13/20 (null = sin evaluaciones de módulo). */
  notaMinimaFinal: number;
  notaMinimaModulo: number | null;
  preguntas: number;
  tiempoPregunta: number;
  continuarClaseId: number | null;
  /** Final con módulos por aprobar: el primero que falta. */
  moduloPendiente: ModuloBreve | null;
  /** Hay un intento empezado: se retoma donde quedó (sin "Antes de empezar"). */
  enCurso: boolean;
}

/** Lo que ve el estudiante de un intento: solo la pregunta actual (ni las anteriores ni las siguientes). */
export interface IntentoEnCurso {
  id: number;
  numero: number;
  intentosMax: number;
  notaMinima: number;
  curso: CursoBreve;
  modulo: ModuloBreve | null;
  total: number;
  /** Índice (0…total-1) de la pregunta actual. */
  actual: number;
  tiempo: number;
  /** Milisegundos que le quedan a la pregunta actual (el servidor manda). */
  restanteMs: number;
  pregunta: { enunciado: string; opciones: string[] };
  /** Opción elegida y aún sin confirmar (borrador autoguardado), o null. */
  elegida: number | null;
}

interface EvaluacionInterna {
  id: number;
  cursoId: number;
  moduloId: number | null;
  notaMinima: number;
  intentosMax: number;
  tiempo: number;
  preguntas: number;
}

/** Margen para la latencia de la red: una pregunta vence a los tiempo + GRACIA. */
const GRACIA_MS = 3000;

async function evaluacionInterna(cursoId: number, moduloId: number | null): Promise<EvaluacionInterna | null> {
  const f = await fila(
    `SELECT e.id, e.curso_id, e.modulo_id, e.nota_minima, e.intentos, e.tiempo_pregunta_seg,
            (SELECT COUNT(DISTINCT p.enunciado) FROM preguntas p WHERE p.evaluacion_id = e.id) AS n
       FROM evaluaciones e WHERE e.curso_id = ? AND ${moduloId === null ? 'e.modulo_id IS NULL' : 'e.modulo_id = ?'}`,
    moduloId === null ? [cursoId] : [cursoId, moduloId],
  );
  if (!f) return null;
  return {
    id: f.id,
    cursoId: f.curso_id,
    moduloId: f.modulo_id ?? null,
    notaMinima: f.nota_minima,
    intentosMax: f.intentos,
    tiempo: f.tiempo_pregunta_seg || 60,
    preguntas: Number(f.n),
  };
}

/** Preguntas (con sus opciones en orden A–D y la correcta) de una evaluación. Si dos tienen el mismo
    enunciado (claveEnunciado), queda solo la primera: un intento nunca repite una pregunta, y el total y la
    nota se calculan sobre la misma lista. */
async function preguntasDe(evaluacionId: number): Promise<PreguntaInterna[]> {
  const vistas = new Set<string>();
  const preguntas = (await filas('SELECT p.id, p.numero, p.clase_id, p.enunciado FROM preguntas p WHERE p.evaluacion_id = ? ORDER BY p.numero', [evaluacionId])).filter((p) => {
    const clave = claveEnunciado(String(p.enunciado));
    if (vistas.has(clave)) return false;
    vistas.add(clave);
    return true;
  });
  if (preguntas.length === 0) return [];
  const opciones = await filas('SELECT id, pregunta_id, texto, es_correcta FROM opciones WHERE pregunta_id IN (?) ORDER BY pregunta_id, letra', [
    preguntas.map((p) => p.id as number),
  ]);
  return preguntas.map((p) => {
    const suyas = opciones.filter((o) => o.pregunta_id === p.id);
    return {
      id: p.id,
      numero: p.numero,
      claseId: p.clase_id ?? null,
      enunciado: p.enunciado,
      opciones: suyas.map((o) => o.texto as string),
      opcionIds: suyas.map((o) => o.id as number),
      correcta: suyas.findIndex((o) => Boolean(o.es_correcta)),
    };
  });
}

/** Mejor nota enviada en una evaluación (null si aún no envía ninguna). */
async function mejorNotaEn(usuarioId: number, evaluacionId: number): Promise<number | null> {
  const f = await fila('SELECT MAX(nota) AS n FROM intentos_evaluacion WHERE usuario_id = ? AND evaluacion_id = ? AND enviado_en IS NOT NULL', [
    usuarioId,
    evaluacionId,
  ]);
  return f?.n === null || f?.n === undefined ? null : Number(f.n);
}

type OrdenIntento = { p: number; o: number[] }[];

function barajar<T>(lista: T[]): T[] {
  const copia = [...lista];
  for (let i = copia.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [copia[i], copia[j]] = [copia[j], copia[i]];
  }
  return copia;
}

/** Orden al azar de las preguntas y, dentro de cada una, de sus opciones. */
const ordenAlAzar = (preguntas: PreguntaInterna[]): OrdenIntento => barajar(preguntas).map((q) => ({ p: q.id, o: barajar(q.opcionIds) }));

const leerOrden = (valor: unknown): OrdenIntento | null => (valor === null || valor === undefined ? null : ((typeof valor === 'string' ? JSON.parse(valor) : valor) as OrdenIntento));

const moduloBreve = (m: Modulo): ModuloBreve => ({ id: m.id, numero: m.numero, titulo: m.titulo });

const porcentajeDe = (clases: Clase[], hechas: Set<number>) =>
  clases.length ? Math.floor((100 * clases.filter((c) => hechas.has(c.id)).length) / clases.length) : 0;

/** Si el estudiante puede rendir la evaluación (final o de un módulo) y, si no, por qué. */
export async function estadoEvaluacion(usuarioId: number, cursoId: number, moduloId: number | null = null): Promise<ResumenEvaluacion> {
  const curso = await cursoPorId(cursoId);
  const vacio = {
    modulo: null,
    completadas: 0,
    total: 0,
    intentosUsados: 0,
    intentosMax: 3,
    notaMinima: 14,
    notaMinimaFinal: 14,
    notaMinimaModulo: null as number | null,
    preguntas: 0,
    tiempoPregunta: 60,
    continuarClaseId: null,
    moduloPendiente: null,
    enCurso: false,
  };
  if (!curso) return { estado: 'no-encontrada', curso: null, ...vacio };
  const datosCurso = { id: curso.id, slug: curso.slug, ...tituloDeCurso(curso) };
  const modulo = moduloId === null ? null : (curso.modulos.find((m) => m.id === moduloId) ?? null);
  if (moduloId !== null && !modulo) return { estado: 'no-encontrada', curso: datosCurso, ...vacio };
  const avance = await avanceEnCurso(usuarioId, cursoId);
  if (!avance) return { estado: 'no-inscrito', curso: datosCurso, ...vacio, modulo: modulo && moduloBreve(modulo) };
  const ev = await evaluacionInterna(cursoId, moduloId);
  const a = await avanceInterno(usuarioId, curso);
  const objetivo = modulo ? modulo.clases : clasesDe(curso);
  const completadas = objetivo.filter((c) => a.hechas.has(c.id)).length;
  const toca = claseQueToca(curso, a);
  const base = {
    curso: datosCurso,
    modulo: modulo && moduloBreve(modulo),
    completadas,
    total: objetivo.length,
    continuarClaseId: (toca ?? avance.ultimaClase).id,
    moduloPendiente: null as ModuloBreve | null,
    notaMinimaFinal: curso.evaluacion.notaMinima,
    notaMinimaModulo: curso.evaluacion.notaMinimaModulo,
  };
  if (!ev || ev.preguntas === 0) return { estado: 'sin-evaluacion', ...vacio, ...base };
  const usados = await intentosEnviados(usuarioId, ev.id);
  const mejor = await mejorNotaEn(usuarioId, ev.id);
  const abierto = await fila('SELECT 1 FROM intentos_evaluacion WHERE usuario_id = ? AND evaluacion_id = ? AND enviado_en IS NULL LIMIT 1', [usuarioId, ev.id]);
  const datosEv = {
    intentosUsados: usados,
    intentosMax: ev.intentosMax,
    notaMinima: ev.notaMinima,
    preguntas: ev.preguntas,
    tiempoPregunta: ev.tiempo,
    enCurso: abierto !== null,
  };
  let estado: EstadoEvaluacion = 'disponible';
  const pendiente = modulo ? undefined : curso.modulos.find((m) => a.evaluaciones.has(m.id) && !a.evaluaciones.get(m.id)!.aprobado);
  if (mejor !== null && mejor >= ev.notaMinima) estado = 'aprobada';
  else if (completadas < objetivo.length) estado = 'bloqueada';
  else if (pendiente) estado = 'modulos-pendientes';
  else if (ev.intentosMax > 0 && usados >= ev.intentosMax && !abierto) estado = 'sin-intentos';
  return { estado, ...base, ...datosEv, moduloPendiente: pendiente ? moduloBreve(pendiente) : null };
}

/** Fila del intento, solo si es de ese estudiante (con los datos de su evaluación). */
async function intentoDe(usuarioId: number, intentoId: number): Promise<Fila | null> {
  return fila(
    `SELECT ie.id, ie.curso_id, ie.evaluacion_id, ie.numero, ie.orden, ie.pregunta_actual, ie.pregunta_inicio, ie.enviado_en,
            e.modulo_id, e.nota_minima, e.intentos, e.tiempo_pregunta_seg
       FROM intentos_evaluacion ie JOIN evaluaciones e ON e.id = ie.evaluacion_id
      WHERE ie.id = ? AND ie.usuario_id = ?`,
    [intentoId, usuarioId],
  );
}

const destinoResultado = (cursoId: number, moduloId: number | null) => `/resultado/${cursoId}${moduloId === null ? '' : `?modulo=${moduloId}`}`;

/** Intentos antiguos (sin orden): se les da orden al azar y el reloj empieza ahora. */
async function prepararIntento(intento: Fila, preguntas: PreguntaInterna[]): Promise<Fila> {
  if (leerOrden(intento.orden) && intento.pregunta_inicio) return intento;
  const orden = ordenAlAzar(preguntas);
  await ejecutar('DELETE FROM respuestas WHERE intento_id = ?', [intento.id]);
  await ejecutar('UPDATE intentos_evaluacion SET orden = ?, pregunta_actual = 0, pregunta_inicio = NOW(3) WHERE id = ? AND orden IS NULL', [
    JSON.stringify(orden),
    intento.id,
  ]);
  const usuario = (await fila('SELECT usuario_id FROM intentos_evaluacion WHERE id = ?', [intento.id]))!.usuario_id as number;
  return (await intentoDe(usuario, intento.id))!;
}

/**
 * Lo vencido en el servidor (aunque la página esté cerrada): cada pregunta cuyo tiempo + GRACIA pasó queda sin
 * responder y empieza la siguiente. Si se acabaron, el intento se envía. Devuelve la fila al día.
 */
async function ponerAlDia(usuarioId: number, intento: Fila, preguntas: PreguntaInterna[]): Promise<Fila> {
  if (intento.enviado_en) return intento;
  const orden = leerOrden(intento.orden)!;
  const limite = intento.tiempo_pregunta_seg * 1000 + GRACIA_MS;
  let actual: number = intento.pregunta_actual;
  let inicio = (intento.pregunta_inicio as Date).getTime();
  const ahora = Date.now();
  if (actual < orden.length && ahora - inicio <= limite) return intento;
  while (actual < orden.length && ahora - inicio > limite) {
    await ejecutar(
      'INSERT INTO respuestas (intento_id, pregunta_id, opcion_id, confirmada_en) VALUES (?, ?, NULL, NOW(3)) ON DUPLICATE KEY UPDATE opcion_id = IF(confirmada_en IS NULL, NULL, opcion_id), confirmada_en = COALESCE(confirmada_en, NOW(3))',
      [intento.id, orden[actual].p],
    );
    actual++;
    inicio += limite;
  }
  await ejecutar('UPDATE intentos_evaluacion SET pregunta_actual = ?, pregunta_inicio = ? WHERE id = ? AND pregunta_actual = ?', [
    actual,
    new Date(inicio),
    intento.id,
    intento.pregunta_actual,
  ]);
  if (actual >= orden.length) await enviarIntento(usuarioId, intento.id, preguntas);
  return (await intentoDe(usuarioId, intento.id))!;
}

/** El intento como lo ve el estudiante (la pregunta actual con sus opciones en el orden de este intento). */
async function vistaIntento(intento: Fila, preguntas: PreguntaInterna[], curso: CursoBreve, modulo: ModuloBreve | null): Promise<IntentoEnCurso> {
  const orden = leerOrden(intento.orden)!;
  const actual: number = intento.pregunta_actual;
  const paso = orden[actual];
  const q = preguntas.find((p) => p.id === paso.p)!;
  const borrador = await fila('SELECT opcion_id FROM respuestas WHERE intento_id = ? AND pregunta_id = ? AND confirmada_en IS NULL', [intento.id, q.id]);
  const elegida = borrador?.opcion_id ? paso.o.indexOf(borrador.opcion_id) : -1;
  const restante = intento.tiempo_pregunta_seg * 1000 - (Date.now() - (intento.pregunta_inicio as Date).getTime());
  return {
    id: intento.id,
    numero: intento.numero,
    intentosMax: intento.intentos,
    notaMinima: intento.nota_minima,
    curso,
    modulo,
    total: orden.length,
    actual,
    tiempo: intento.tiempo_pregunta_seg,
    restanteMs: Math.max(0, Math.round(restante)),
    pregunta: { enunciado: q.enunciado, opciones: paso.o.map((id) => q.opciones[q.opcionIds.indexOf(id)]) },
    elegida: elegida >= 0 ? elegida : null,
  };
}

/** Intento sin enviar de una evaluación, o null. */
async function intentoAbiertoDe(usuarioId: number, evaluacionId: number): Promise<Fila | null> {
  const f = await fila('SELECT id FROM intentos_evaluacion WHERE usuario_id = ? AND evaluacion_id = ? AND enviado_en IS NULL ORDER BY numero DESC LIMIT 1', [
    usuarioId,
    evaluacionId,
  ]);
  return f ? intentoDe(usuarioId, f.id) : null;
}

export type ResultadoAbrir = { resumen: ResumenEvaluacion; intento: IntentoEnCurso | null; destino: string | null };

/**
 * Lo que muestra la pantalla de Evaluación: el intento empezado (al día con el reloj del servidor) o, si no hay,
 * el resumen para "Antes de empezar". `destino`: el intento se terminó solo (se le acabó el tiempo) → su resultado.
 */
export async function abrirEvaluacion(usuarioId: number, cursoId: number, moduloId: number | null, empezar = false): Promise<ResultadoAbrir> {
  let resumen = await estadoEvaluacion(usuarioId, cursoId, moduloId);
  if (!resumen.curso || resumen.estado === 'no-inscrito' || resumen.estado === 'no-encontrada' || resumen.estado === 'sin-evaluacion') {
    return { resumen, intento: null, destino: null };
  }
  const ev = (await evaluacionInterna(cursoId, moduloId))!;
  const preguntas = await preguntasDe(ev.id);
  let intento = await intentoAbiertoDe(usuarioId, ev.id);
  if (!intento && empezar && resumen.estado === 'disponible') {
    // INSERT IGNORE: si dos pestañas empiezan a la vez, el índice único (usuario, evaluación, número) evita el duplicado.
    await ejecutar(
      'INSERT IGNORE INTO intentos_evaluacion (usuario_id, curso_id, evaluacion_id, numero, orden, pregunta_actual, pregunta_inicio) VALUES (?, ?, ?, ?, ?, 0, NOW(3))',
      [usuarioId, cursoId, ev.id, resumen.intentosUsados + 1, JSON.stringify(ordenAlAzar(preguntas))],
    );
    intento = await intentoAbiertoDe(usuarioId, ev.id);
  }
  if (!intento) return { resumen, intento: null, destino: null };
  intento = await prepararIntento(intento, preguntas);
  intento = await ponerAlDia(usuarioId, intento, preguntas);
  if (intento.enviado_en) {
    resumen = await estadoEvaluacion(usuarioId, cursoId, moduloId);
    return { resumen, intento: null, destino: destinoResultado(cursoId, moduloId) };
  }
  return { resumen: { ...resumen, enCurso: true }, intento: await vistaIntento(intento, preguntas, resumen.curso, resumen.modulo), destino: null };
}

/** Para el estado parcial de la pantalla: la pregunta actual y la opción guardada como borrador. */
export async function borradorDeIntento(usuarioId: number, intentoId: number): Promise<{ actual: number; elegida: number | null } | null> {
  let intento = await intentoDe(usuarioId, intentoId);
  if (!intento || intento.enviado_en || !leerOrden(intento.orden)) return null;
  const preguntas = await preguntasDe(intento.evaluacion_id);
  intento = await ponerAlDia(usuarioId, intento, preguntas);
  if (intento.enviado_en) return null;
  const paso = leerOrden(intento.orden)![intento.pregunta_actual];
  const b = await fila('SELECT opcion_id FROM respuestas WHERE intento_id = ? AND pregunta_id = ? AND confirmada_en IS NULL', [intento.id, paso.p]);
  const k = b?.opcion_id ? paso.o.indexOf(b.opcion_id) : -1;
  return { actual: intento.pregunta_actual, elegida: k >= 0 ? k : null };
}

export type EstadoRespuesta = 'ok' | 'no-encontrado' | 'enviado' | 'fuera-de-orden' | 'invalida' | 'tiempo';

/** Autoguardado de la opción elegida en la pregunta actual (borrador: aún se puede cambiar hasta confirmar). */
export async function guardarBorrador(usuarioId: number, intentoId: number, indice: number, opcion: number): Promise<EstadoRespuesta> {
  let intento = await intentoDe(usuarioId, intentoId);
  if (!intento) return 'no-encontrado';
  if (intento.enviado_en) return 'enviado';
  const preguntas = await preguntasDe(intento.evaluacion_id);
  intento = await prepararIntento(intento, preguntas);
  intento = await ponerAlDia(usuarioId, intento, preguntas);
  if (intento.enviado_en) return 'tiempo';
  if (indice !== intento.pregunta_actual) return 'fuera-de-orden';
  const paso = leerOrden(intento.orden)![indice];
  if (!Number.isInteger(opcion) || opcion < 0 || opcion >= paso.o.length) return 'invalida';
  const opcionId = paso.o[opcion];
  const r = await ejecutar(
    `INSERT INTO respuestas (intento_id, pregunta_id, opcion_id) VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE opcion_id = IF(confirmada_en IS NULL, VALUES(opcion_id), opcion_id)`,
    [intento.id, paso.p, opcionId],
  );
  return r.affectedRows >= 0 ? 'ok' : 'fuera-de-orden';
}

export type ResultadoConfirmar =
  | { estado: 'ok' | 'fuera-de-orden' | 'tiempo'; intento: IntentoEnCurso | null; destino: string | null; nota?: number; aprobado?: boolean }
  | { estado: 'no-encontrado' | 'invalida' };

/**
 * Confirma la respuesta de la pregunta actual (opcion null = se le acabó el tiempo: queda sin responder) y pasa a
 * la siguiente; en la última, envía el intento. Una pregunta ya confirmada no se puede cambiar ni volver a ver.
 */
export async function confirmarRespuesta(usuarioId: number, intentoId: number, indice: number, opcion: number | null): Promise<ResultadoConfirmar> {
  let intento = await intentoDe(usuarioId, intentoId);
  if (!intento) return { estado: 'no-encontrado' };
  const cursoBreve = async (): Promise<{ curso: CursoBreve; modulo: ModuloBreve | null }> => {
    const curso = (await cursoPorId(intento!.curso_id))!;
    const m = intento!.modulo_id === null ? null : curso.modulos.find((x) => x.id === intento!.modulo_id);
    return { curso: { id: curso.id, slug: curso.slug, ...tituloDeCurso(curso) }, modulo: m ? moduloBreve(m) : null };
  };
  const destino = destinoResultado(intento.curso_id, intento.modulo_id ?? null);
  if (intento.enviado_en) return { estado: 'fuera-de-orden', intento: null, destino };
  const preguntas = await preguntasDe(intento.evaluacion_id);
  intento = await prepararIntento(intento, preguntas);
  intento = await ponerAlDia(usuarioId, intento, preguntas);
  if (intento.enviado_en) return { estado: 'tiempo', intento: null, destino };
  const { curso, modulo } = await cursoBreve();
  if (indice !== intento.pregunta_actual) return { estado: 'fuera-de-orden', intento: await vistaIntento(intento, preguntas, curso, modulo), destino: null };
  const orden = leerOrden(intento.orden)!;
  const paso = orden[indice];
  if (opcion !== null && (!Number.isInteger(opcion) || opcion < 0 || opcion >= paso.o.length)) return { estado: 'invalida' };
  const opcionId = opcion === null ? null : paso.o[opcion];
  // Primero se avanza (condicionado a la pregunta actual): si llegan dos confirmaciones a la vez, solo una cuenta.
  const r = await ejecutar('UPDATE intentos_evaluacion SET pregunta_actual = pregunta_actual + 1, pregunta_inicio = NOW(3) WHERE id = ? AND pregunta_actual = ? AND enviado_en IS NULL', [
    intento.id,
    indice,
  ]);
  if (r.affectedRows === 0) {
    const fresco = (await intentoDe(usuarioId, intento.id))!;
    if (fresco.enviado_en) return { estado: 'fuera-de-orden', intento: null, destino };
    return { estado: 'fuera-de-orden', intento: await vistaIntento(fresco, preguntas, curso, modulo), destino: null };
  }
  await ejecutar(
    'INSERT INTO respuestas (intento_id, pregunta_id, opcion_id, confirmada_en) VALUES (?, ?, ?, NOW(3)) ON DUPLICATE KEY UPDATE opcion_id = VALUES(opcion_id), confirmada_en = NOW(3)',
    [intento.id, paso.p, opcionId],
  );
  if (indice + 1 >= orden.length) {
    const envio = await enviarIntento(usuarioId, intento.id, preguntas);
    return { estado: 'ok', intento: null, destino, nota: envio?.nota, aprobado: envio?.aprobado };
  }
  const siguiente = (await intentoDe(usuarioId, intento.id))!;
  return { estado: 'ok', intento: await vistaIntento(siguiente, preguntas, curso, modulo), destino: null };
}

/** Respuestas de un intento como índice de opción (0–3, orden original A–D) por pregunta, o null si no respondió. */
async function respuestasComoIndices(intentoId: number, preguntas: PreguntaInterna[]): Promise<(number | null)[]> {
  const guardadas = await filas('SELECT pregunta_id, opcion_id FROM respuestas WHERE intento_id = ? AND confirmada_en IS NOT NULL', [intentoId]);
  return preguntas.map((p) => {
    const r = guardadas.find((g) => g.pregunta_id === p.id);
    if (!r || r.opcion_id === null) return null;
    const k = p.opcionIds.indexOf(r.opcion_id);
    return k >= 0 ? k : null;
  });
}

/** Envía el intento: calcula la nota (sin responder = incorrecta). Vale la mejor nota de todos los intentos. */
async function enviarIntento(usuarioId: number, intentoId: number, preguntas: PreguntaInterna[]): Promise<{ nota: number; aprobado: boolean } | null> {
  const intento = await intentoDe(usuarioId, intentoId);
  if (!intento || intento.enviado_en) return null;
  const respuestas = await respuestasComoIndices(intento.id, preguntas);
  const correctas = preguntas.filter((q, i) => respuestas[i] === q.correcta).length;
  const nota = preguntas.length ? Math.round((correctas / preguntas.length) * 20) : 0;
  // "enviado_en IS NULL": si llegan dos envíos a la vez, solo cuenta el primero.
  const r = await ejecutar(
    'UPDATE intentos_evaluacion SET enviado_en = NOW(), correctas = ?, nota = ?, pregunta_actual = ? WHERE id = ? AND enviado_en IS NULL',
    [correctas, nota, preguntas.length, intento.id],
  );
  if (r.affectedRows === 0) return null;
  await ejecutar('UPDATE inscripciones SET ultimo_acceso = NOW() WHERE usuario_id = ? AND curso_id = ?', [usuarioId, intento.curso_id]);
  return { nota, aprobado: nota >= intento.nota_minima };
}

export interface ResultadoEvaluacion {
  curso: CursoBreve;
  /** null = evaluación final. */
  modulo: ModuloBreve | null;
  ultimo: { numero: number; correctas: number; total: number; nota: number; enviadoEn: Date };
  mejorNota: number;
  aprobado: boolean;
  notaMinima: number;
  intentosUsados: number;
  /** 0 = sin límite (módulo). */
  intentosMax: number;
  porcentajeContenido: number;
  certificado: string | null;
  /** Clases para repasar: una por clase de la que salió alguna pregunta fallada en el último intento (en orden de pregunta). */
  repasar: ClaseParaRepasar[];
  /** Módulo aprobado: lo que sigue (la primera clase del siguiente módulo o la evaluación final). */
  siguiente: { tipo: 'clase'; id: number; codigo: string } | { tipo: 'final' } | null;
}

export interface ClaseParaRepasar {
  /** Números de las preguntas falladas que salen de esta clase (en el orden en que las vio). */
  preguntas: number[];
  clase: { id: number; codigo: string; titulo: string };
}

/** Resultado del último intento enviado de la evaluación final o de un módulo (null si aún no la rinde). */
export async function resultadoEvaluacion(usuarioId: number, cursoId: number, moduloId: number | null = null): Promise<ResultadoEvaluacion | null> {
  const curso = await cursoPorId(cursoId);
  const avance = curso && (await avanceEnCurso(usuarioId, cursoId));
  if (!curso || !avance) return null;
  const modulo = moduloId === null ? null : curso.modulos.find((m) => m.id === moduloId);
  if (moduloId !== null && !modulo) return null;
  const ev = await evaluacionInterna(cursoId, moduloId);
  if (!ev) return null;
  const enviados = await filas(
    `SELECT id, numero, correctas, nota, enviado_en, orden FROM intentos_evaluacion
      WHERE usuario_id = ? AND evaluacion_id = ? AND enviado_en IS NOT NULL ORDER BY enviado_en DESC, numero DESC`,
    [usuarioId, ev.id],
  );
  const ultimo = enviados[0];
  if (!ultimo) return null;
  const mejorNota = Math.max(...enviados.map((x) => Number(x.nota)));
  const preguntas = await preguntasDe(ev.id);
  const total = preguntas.length;
  // Número de cada pregunta tal como la vio en ese intento (orden al azar); los intentos antiguos, el original.
  const orden = leerOrden(ultimo.orden);
  const numeroVisto = (q: PreguntaInterna) => (orden ? orden.findIndex((x) => x.p === q.id) + 1 : q.numero);
  // Sin responder también cuenta como fallada (igual que en la nota).
  const respuestas = await respuestasComoIndices(ultimo.id, preguntas);
  const clases = new Map(clasesDe(curso).map((c) => [c.id, c]));
  const repasar: ClaseParaRepasar[] = [];
  [...preguntas]
    .sort((x, y) => numeroVisto(x) - numeroVisto(y))
    .forEach((q) => {
      const i = preguntas.indexOf(q);
      const clase = q.claseId === null ? undefined : clases.get(q.claseId);
      if (respuestas[i] === q.correcta || !clase) return;
      const ya = repasar.find((r) => r.clase.id === clase.id);
      if (ya) ya.preguntas.push(numeroVisto(q));
      else repasar.push({ preguntas: [numeroVisto(q)], clase: { id: clase.id, codigo: clase.codigo, titulo: clase.titulo } });
    });
  const aprobado = mejorNota >= ev.notaMinima;
  let siguiente: ResultadoEvaluacion['siguiente'] = null;
  if (modulo && aprobado) {
    const proximo = curso.modulos.find((m) => m.numero > modulo.numero && m.clases.length > 0);
    siguiente = proximo ? { tipo: 'clase', id: proximo.clases[0].id, codigo: proximo.clases[0].codigo } : curso.tieneEvaluacion ? { tipo: 'final' } : null;
  }
  const cert = modulo ? null : await fila("SELECT codigo FROM certificados WHERE usuario_id = ? AND curso_id = ? AND estado = 'valido'", [usuarioId, cursoId]);
  return {
    curso: { id: curso.id, slug: curso.slug, ...tituloDeCurso(curso) },
    modulo: modulo ? moduloBreve(modulo) : null,
    ultimo: { numero: ultimo.numero, correctas: ultimo.correctas, total, nota: Number(ultimo.nota), enviadoEn: ultimo.enviado_en },
    mejorNota,
    aprobado,
    notaMinima: ev.notaMinima,
    intentosUsados: enviados.length,
    intentosMax: ev.intentosMax,
    porcentajeContenido: modulo ? porcentajeDe(modulo.clases, await completadasEn(usuarioId, cursoId)) : avance.porcentaje,
    certificado: cert?.codigo ?? null,
    repasar,
    siguiente,
  };
}

/** Preguntas de una evaluación sin las respuestas correctas (solo para las demostraciones de /estados). */
export async function preguntasPublicas(cursoId: number, moduloId: number | null = null): Promise<{ curso: CursoBreve; modulo: ModuloBreve | null; preguntas: Pregunta[]; tiempo: number; notaMinima: number; intentosMax: number } | null> {
  const curso = await cursoPorId(cursoId);
  const ev = curso && (await evaluacionInterna(cursoId, moduloId));
  const preguntas = ev ? await preguntasDe(ev.id) : [];
  if (!curso || !ev || preguntas.length === 0) return null;
  const m = moduloId === null ? null : curso.modulos.find((x) => x.id === moduloId);
  return {
    curso: { id: curso.id, slug: curso.slug, ...tituloDeCurso(curso) },
    modulo: m ? moduloBreve(m) : null,
    preguntas: preguntas.map(({ numero, enunciado, opciones }) => ({ numero, enunciado, opciones })),
    tiempo: ev.tiempo,
    notaMinima: ev.notaMinima,
    intentosMax: ev.intentosMax,
  };
}

// ─── Certificados ──────────────────────────────────────────────────

/** 10 caracteres en mayúsculas y números, sin O, 0, I ni 1 (CLAUDE.md §8). */
export const ALFABETO_CODIGO = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

async function nuevoCodigo(): Promise<string> {
  let codigo = '';
  do {
    codigo = Array.from({ length: 10 }, () => ALFABETO_CODIGO[randomInt(ALFABETO_CODIGO.length)]).join('');
  } while (await fila('SELECT 1 FROM certificados WHERE codigo = ?', [codigo]));
  return codigo;
}

export interface CertificadoVista extends Certificado {
  curso: { id: number; slug: string; titulo: string; horas: number; color: string; icono: IconoCurso; categoria: Categoria; nivel: Nivel };
  /** Mejor nota (sobre 20) de la evaluación final del curso; null si no hay intento enviado. Sale en el certificado. */
  notaFinal: number | null;
}

const SELECT_CERTIFICADO = `
  SELECT ce.codigo, ce.usuario_id, ce.curso_id, ce.nombre, ce.emitido_en, ce.estado, ce.motivo, ce.anulado_por, ce.anulado_en,
         c.slug, c.titulo, c.horas, cat.slug AS categoria, c.icono, c.nivel,
         (SELECT MAX(ie.nota) FROM intentos_evaluacion ie JOIN evaluaciones e ON e.id = ie.evaluacion_id
           WHERE e.curso_id = ce.curso_id AND e.modulo_id IS NULL AND ie.usuario_id = ce.usuario_id
             AND ie.enviado_en IS NOT NULL) AS nota_final
    FROM certificados ce JOIN cursos c ON c.id = ce.curso_id JOIN categorias cat ON cat.id = c.categoria_id`;

function aCertificadoVista(f: Fila): CertificadoVista {
  return {
    codigo: f.codigo,
    usuarioId: f.usuario_id,
    cursoId: f.curso_id,
    nombre: f.nombre,
    emitidoEn: f.emitido_en,
    estado: f.estado,
    motivo: f.motivo,
    anuladoEn: f.anulado_en,
    anuladoPor: f.anulado_por,
    curso: { id: f.curso_id, slug: f.slug, titulo: f.titulo, horas: f.horas, color: colorDeCategoria(f.categoria), icono: f.icono, categoria: f.categoria, nivel: f.nivel },
    notaFinal: f.nota_final === null || f.nota_final === undefined ? null : Number(f.nota_final),
  };
}

/**
 * Emite el certificado con el nombre confirmado. Si ya hay uno válido, lo devuelve (no duplica).
 * 'anulado': el administrador anuló el de este curso y la base admite uno solo por estudiante y curso.
 */
export async function emitirCertificado(
  usuarioId: number,
  cursoId: number,
  nombre: string,
): Promise<{ estado: 'ok'; certificado: CertificadoVista } | { estado: 'no-aprobado' | 'anulado' }> {
  const buscar = () => fila(`${SELECT_CERTIFICADO} WHERE ce.usuario_id = ? AND ce.curso_id = ?`, [usuarioId, cursoId]);
  const existente = await buscar();
  if (existente) return existente.estado === 'valido' ? { estado: 'ok', certificado: aCertificadoVista(existente) } : { estado: 'anulado' };
  const avance = await avanceEnCurso(usuarioId, cursoId);
  if (!avance?.aprobado) return { estado: 'no-aprobado' };
  // INSERT IGNORE + índice único (usuario, curso): dos clics a la vez no emiten dos certificados.
  await ejecutar('INSERT IGNORE INTO certificados (codigo, usuario_id, curso_id, nombre) VALUES (?, ?, ?, ?)', [
    await nuevoCodigo(),
    usuarioId,
    cursoId,
    nombre,
  ]);
  return { estado: 'ok', certificado: aCertificadoVista((await buscar())!) };
}

/** Certificados del estudiante, del más reciente al más antiguo. */
export async function certificadosDe(usuarioId: number): Promise<CertificadoVista[]> {
  return (await filas(`${SELECT_CERTIFICADO} WHERE ce.usuario_id = ? ORDER BY ce.emitido_en DESC`, [usuarioId])).map(aCertificadoVista);
}

export async function certificadoPorCodigo(codigo: string): Promise<CertificadoVista | null> {
  const f = await fila(`${SELECT_CERTIFICADO} WHERE ce.codigo = ?`, [codigo]);
  return f && aCertificadoVista(f);
}

/** Verificación pública: solo nombre, curso y fecha (CLAUDE.md §8). */
export async function verificarCertificado(
  codigo: string,
): Promise<
  | { estado: 'valido' | 'anulado'; codigo: string; nombre: string; curso: string; emitidoEn: Date; anuladoEn: Date | null }
  | { estado: 'no-encontrado'; codigo: string }
> {
  const c = await certificadoPorCodigo(codigo);
  if (!c) return { estado: 'no-encontrado', codigo };
  return { estado: c.estado, codigo: c.codigo, nombre: c.nombre, curso: c.curso.titulo, emitidoEn: c.emitidoEn, anuladoEn: c.anuladoEn };
}

// ─── Avisos (notificaciones) ───────────────────────────────────────
// Lo pendiente (evaluaciones y próximas clases) sale de pendientesDeEstudiante(); aquí, los avisos de cada curso.
// Qué avisos leyó cada estudiante NO tiene tabla: queda en memoria (se pierde al reiniciar el servidor).

export interface Aviso {
  id: string;
  tipo: 'certificado' | 'evaluacion' | 'resultado';
  titulo: string;
  texto: string;
  enlace: string;
  fecha: Date;
  leido: boolean;
}

const global = globalThis as typeof globalThis & { __aulavivaAvisosLeidos?: Map<number, Set<string>> };
const avisosLeidos = (global.__aulavivaAvisosLeidos ??= new Map());

export async function avisosDe(usuarioId: number): Promise<Aviso[]> {
  const leidos = avisosLeidos.get(usuarioId) ?? new Set<string>();
  const certificados = new Map(
    (await filas("SELECT codigo, curso_id, emitido_en FROM certificados WHERE usuario_id = ? AND estado = 'valido'", [usuarioId])).map((f) => [
      f.curso_id as number,
      f,
    ]),
  );
  const avisos: Omit<Aviso, 'leido'>[] = [];
  for (const a of await avancesDe(usuarioId)) {
    const cert = certificados.get(a.cursoId);
    if (cert) {
      avisos.push({
        id: `cert-${cert.codigo}`,
        tipo: 'certificado',
        titulo: t(idiomaInterfaz(), 'avisos.certificadoTitulo', { curso: a.titulo }),
        texto: t(idiomaInterfaz(), 'avisos.certificadoTexto', { codigo: cert.codigo }),
        enlace: `/certificados?codigo=${cert.codigo}`,
        fecha: cert.emitido_en,
      });
    } else if (a.aprobado) {
      avisos.push({
        id: `aprobado-${a.cursoId}`,
        tipo: 'resultado',
        titulo: t(idiomaInterfaz(), 'avisos.aprobadoTitulo', { curso: a.titulo }),
        texto: t(idiomaInterfaz(), 'avisos.aprobadoTexto'),
        enlace: `/resultado/${a.cursoId}`,
        fecha: a.ultimoAcceso,
      });
    } else if (a.evaluacionHabilitada) {
      const ev = await fila('SELECT nota_minima, intentos FROM evaluaciones WHERE curso_id = ? AND modulo_id IS NULL', [a.cursoId]);
      avisos.push({
        id: `evaluacion-${a.cursoId}`,
        tipo: 'evaluacion',
        titulo: t(idiomaInterfaz(), 'avisos.evaluacionTitulo', { curso: a.titulo }),
        texto: t(idiomaInterfaz(), 'avisos.evaluacionTexto', { intentos: ev?.intentos ?? 3, nota: ev?.nota_minima ?? 14 }),
        enlace: `/evaluacion/${a.cursoId}`,
        fecha: a.ultimoAcceso,
      });
    }
  }
  return avisos.sort((x, y) => y.fecha.getTime() - x.fecha.getTime()).map((x) => ({ ...x, leido: leidos.has(x.id) }));
}

export async function marcarAvisosLeidos(usuarioId: number): Promise<void> {
  const ids = (await avisosDe(usuarioId)).map((a) => a.id);
  avisosLeidos.set(usuarioId, new Set([...(avisosLeidos.get(usuarioId) ?? []), ...ids]));
}

// ─── Administrador (Fase 7) ────────────────────────────────────────
// Deshabilitar un curso = estado "borrador" (sale del catálogo; los inscritos lo siguen viendo).
// Eliminar = DELETE, solo si no tiene inscritos (CLAUDE.md §5.3).

/** Motivos de anulación que ofrece el modal (admin-06). Queda registrado quién, cuándo y por qué.
    Se guardan en español; en pantalla se muestran con admin.certificados.motivo1…4 (mismo orden). */
export const MOTIVOS_ANULACION = [
  'Datos del estudiante incorrectos',
  'Emitido por error',
  'Fraude o copia en la evaluación',
  'Solicitud del estudiante',
] as const;

export interface CertificadoAdmin {
  codigo: string;
  /** Nombre confirmado al emitirlo (el que sale en el certificado). */
  estudiante: string;
  curso: string;
  emitidoEn: Date;
  estado: 'valido' | 'anulado';
  motivo: string | null;
  anuladoEn: Date | null;
  anuladoPor: string | null;
}

const SELECT_CERTIFICADO_ADMIN = `
  SELECT ce.codigo, ce.nombre, c.titulo, ce.emitido_en, ce.estado, ce.motivo, ce.anulado_en,
         CASE WHEN ce.anulado_por IS NULL THEN NULL ELSE COALESCE(a.nombre, 'Administrador') END AS anulado_por
    FROM certificados ce
    JOIN cursos c ON c.id = ce.curso_id
    LEFT JOIN usuarios a ON a.id = ce.anulado_por`;

function aCertificadoAdmin(f: Fila): CertificadoAdmin {
  return {
    codigo: f.codigo,
    estudiante: f.nombre,
    curso: f.titulo,
    emitidoEn: f.emitido_en,
    estado: f.estado,
    motivo: f.motivo,
    anuladoEn: f.anulado_en,
    anuladoPor: f.anulado_por,
  };
}

/** Los últimos `limite` certificados emitidos (Panel del administrador). */
export async function ultimosCertificadosAdmin(limite: number): Promise<CertificadoAdmin[]> {
  return (await filas(`${SELECT_CERTIFICADO_ADMIN} ORDER BY ce.emitido_en DESC, ce.codigo LIMIT ?`, [limite])).map(aCertificadoAdmin);
}

/**
 * Certificados emitidos, del más reciente al más antiguo, de a 20 por página (admin-05).
 * `q` busca en el código, el estudiante o el curso; `estado` filtra válidos o anulados; todo en el servidor.
 * `conteos` da cuántos hay de cada estado con la búsqueda aplicada (los números de los chips del filtro).
 */
export async function listarCertificadosAdmin(
  { q = '', estado = '', pagina = 1, porPagina = POR_PAGINA_ADMIN }: { q?: string; estado?: '' | 'valido' | 'anulado'; pagina?: number; porPagina?: number } = {},
): Promise<PaginaAdmin<CertificadoAdmin> & { conteos: { todos: number; valido: number; anulado: number } }> {
  const busqueda = q.trim();
  const condBusqueda = busqueda ? '(ce.codigo LIKE ? OR ce.nombre LIKE ? OR c.titulo LIKE ?)' : '1 = 1';
  const params: Valor[] = busqueda ? [patronLike(busqueda), patronLike(busqueda), patronLike(busqueda)] : [];
  const c = await fila(
    `SELECT COUNT(*) AS todos, COALESCE(SUM(ce.estado = 'valido'), 0) AS valido, COALESCE(SUM(ce.estado = 'anulado'), 0) AS anulado
       FROM certificados ce JOIN cursos c ON c.id = ce.curso_id
      WHERE ${condBusqueda}`,
    params,
  );
  const conteos = { todos: Number(c?.todos ?? 0), valido: Number(c?.valido ?? 0), anulado: Number(c?.anulado ?? 0) };
  const total = estado ? conteos[estado] : conteos.todos;
  const rango = rangoPagina(total, pagina, porPagina);
  const condicion = estado ? `${condBusqueda} AND ce.estado = ?` : condBusqueda;
  const lista = await filas(
    `${SELECT_CERTIFICADO_ADMIN} WHERE ${condicion} ORDER BY ce.emitido_en DESC, ce.codigo LIMIT ? OFFSET ?`,
    [...params, ...(estado ? [estado] : []), porPagina, rango.offset],
  );
  return { items: lista.map(aCertificadoAdmin), total, pagina: rango.pagina, paginas: rango.paginas, porPagina, conteos };
}

/**
 * Anula un certificado válido (admin-06 a admin-10). La verificación pública pasa a decir "Anulado".
 * `guardar: false` (simulación de /estados) responde igual pero no cambia nada.
 */
export async function anularCertificado(
  codigo: string,
  motivo: string,
  adminId: number,
  guardar = true,
): Promise<{ estado: 'ok'; certificado: CertificadoAdmin; deshacer: string | null } | { estado: 'no-encontrado' } | { estado: 'ya-anulado'; certificado: CertificadoAdmin }> {
  const buscar = () => fila(`${SELECT_CERTIFICADO_ADMIN} WHERE ce.codigo = ?`, [codigo]);
  const actual = await buscar();
  if (!actual) return { estado: 'no-encontrado' };
  if (actual.estado === 'anulado') return { estado: 'ya-anulado', certificado: aCertificadoAdmin(actual) };
  if (!guardar) {
    const admin = await buscarUsuarioPorId(adminId);
    return {
      estado: 'ok',
      certificado: { ...aCertificadoAdmin(actual), estado: 'anulado', motivo, anuladoEn: new Date(), anuladoPor: admin?.nombre ?? 'Administrador' },
      deshacer: null,
    };
  }
  const r = await ejecutar(
    "UPDATE certificados SET estado = 'anulado', motivo = ?, anulado_por = ?, anulado_en = NOW() WHERE codigo = ? AND estado = 'valido'",
    [motivo, adminId, codigo],
  );
  const despues = (await buscar())!;
  if (r.affectedRows === 0) return { estado: 'ya-anulado', certificado: aCertificadoAdmin(despues) };
  // Deshacer (8 s): vuelve a quedar válido. La confirmación activa (código + casilla + 3 s) se pide antes.
  return { estado: 'ok', certificado: aCertificadoAdmin(despues), deshacer: await crearDeshacer(adminId, 'anular', { codigo }) };
}

export type EstadoCursoAdmin = 'publicado' | 'programado' | 'deshabilitado';

export interface CursoAdmin {
  id: number;
  slug: string;
  /** En el idioma elegido si la base lo tiene (titulo_qu / titulo_en); tituloLang dice cuál. */
  titulo: string;
  tituloLang: Idioma;
  categoria: Categoria;
  nivel: Nivel;
  instructor: string;
  totalClases: number;
  inscritos: number;
  certificados: number;
  estado: EstadoCursoAdmin;
  /** AAAA-MM-DD de publicación (solo los creados por un administrador; los de la carga inicial ya están publicados). */
  fechaPublicacion: string | null;
  creadoPorAdmin: boolean;
}

const SELECT_CURSO_ADMIN = `
  SELECT c.id, c.slug, c.titulo, c.titulo_qu, c.titulo_en, cat.slug AS categoria, c.nivel, c.instructor, c.creado_por,
         DATE_FORMAT(c.fecha_publicacion, '%Y-%m-%d') AS fecha,
         CASE WHEN c.estado = 'borrador' THEN 'deshabilitado'
              WHEN c.fecha_publicacion > CURDATE() THEN 'programado'
              ELSE 'publicado' END AS estado_admin,
         (SELECT COUNT(*) FROM clases cl JOIN modulos m ON m.id = cl.modulo_id WHERE m.curso_id = c.id) AS total_clases,
         (SELECT COUNT(*) FROM inscripciones i WHERE i.curso_id = c.id) AS inscritos,
         (SELECT COUNT(*) FROM certificados ce WHERE ce.curso_id = c.id AND ce.estado = 'valido') AS certificados
    FROM cursos c JOIN categorias cat ON cat.id = c.categoria_id`;

function aCursoAdmin(f: Fila): CursoAdmin {
  const creadoPorAdmin = f.creado_por !== null;
  return {
    id: f.id,
    slug: f.slug,
    ...tituloLocal({ titulo: f.titulo, titulo_qu: f.titulo_qu, titulo_en: f.titulo_en }),
    categoria: f.categoria,
    nivel: f.nivel,
    instructor: f.instructor,
    totalClases: Number(f.total_clases),
    inscritos: Number(f.inscritos),
    certificados: Number(f.certificados),
    estado: f.estado_admin,
    fechaPublicacion: creadoPorAdmin ? f.fecha : null,
    creadoPorAdmin,
  };
}

/** Lista de cursos del administrador: los creados por un administrador primero, luego del más nuevo al más antiguo. */
export async function listarCursosAdmin(): Promise<CursoAdmin[]> {
  return (await filas(`${SELECT_CURSO_ADMIN} ORDER BY c.creado_por IS NOT NULL DESC, c.id DESC`)).map(aCursoAdmin);
}

/**
 * Cambia el estado de un curso (CLAUDE.md §5.3: si tiene inscritos no se elimina, solo se deshabilita).
 *   deshabilitar → estado "borrador": sale del catálogo; los inscritos lo siguen viendo
 *   habilitar    → estado "publicado": vuelve al catálogo
 *   eliminar     → DELETE, solo sin inscritos
 */
export async function cambiarEstadoCurso(
  id: number,
  accion: 'deshabilitar' | 'habilitar' | 'eliminar',
  guardar = true,
  /** Quien lo hace: al deshabilitar recibe un token de "Deshacer" (8 s). */
  adminId?: number,
): Promise<
  { estado: 'ok'; curso: CursoAdmin | null; deshacer?: string | null } | { estado: 'no-encontrado' } | { estado: 'tiene-inscritos'; inscritos: number }
> {
  const buscar = async () => {
    const f = await fila(`${SELECT_CURSO_ADMIN} WHERE c.id = ?`, [id]);
    return f && aCursoAdmin(f);
  };
  const actual = await buscar();
  if (!actual) return { estado: 'no-encontrado' };
  if (accion === 'eliminar') {
    if (actual.inscritos > 0) return { estado: 'tiene-inscritos', inscritos: actual.inscritos };
    if (guardar) {
      // La condición se repite en el DELETE por si alguien se inscribió en este instante.
      const r = await ejecutar('DELETE FROM cursos WHERE id = ? AND NOT EXISTS (SELECT 1 FROM inscripciones i WHERE i.curso_id = ?)', [id, id]);
      if (r.affectedRows === 0) return { estado: 'tiene-inscritos', inscritos: (await buscar())?.inscritos ?? 1 };
    }
    return { estado: 'ok', curso: null };
  }
  if (!guardar) return { estado: 'ok', curso: { ...actual, estado: accion === 'deshabilitar' ? 'deshabilitado' : 'publicado' } };
  const r = await ejecutar('UPDATE cursos SET estado = ? WHERE id = ?', [accion === 'deshabilitar' ? 'borrador' : 'publicado', id]);
  const deshacer = accion === 'deshabilitar' && adminId && r.changedRows > 0 ? await crearDeshacer(adminId, 'deshabilitar', { cursoId: id }) : null;
  return { estado: 'ok', curso: await buscar(), deshacer };
}

export interface UsuarioAdmin {
  id: number;
  nombre: string;
  correo: string;
  registradoEn: Date;
  cursos: number;
  aprobados: number;
  certificados: number;
  /** Último acceso a una clase (null si nunca entró a un curso). */
  ultimoAcceso: Date | null;
  /** db/08: false = desactivado por un administrador (no puede entrar). */
  activo: boolean;
}

/**
 * Desactiva o reactiva la cuenta de un estudiante (con "Deshacer" de 8 s). Desactivar cierra sus sesiones.
 * `guardar: false` (simulación de /estados) responde igual pero no cambia nada.
 */
export async function cambiarEstadoUsuario(
  adminId: number,
  usuarioId: number,
  accion: 'desactivar' | 'activar',
  guardar = true,
): Promise<{ estado: 'ok'; activo: boolean; deshacer: string | null } | { estado: 'no-encontrado' }> {
  const u = await fila("SELECT id, activo FROM usuarios WHERE id = ? AND rol = 'estudiante'", [usuarioId]);
  if (!u) return { estado: 'no-encontrado' };
  const activo = accion === 'activar';
  if (!guardar) return { estado: 'ok', activo, deshacer: null };
  if (Boolean(u.activo) === activo) return { estado: 'ok', activo, deshacer: null };
  await ejecutar("UPDATE usuarios SET activo = ? WHERE id = ? AND rol = 'estudiante'", [activo, usuarioId]);
  if (!activo) await ejecutar('DELETE FROM sesiones WHERE usuario_id = ?', [usuarioId]);
  return { estado: 'ok', activo, deshacer: await crearDeshacer(adminId, accion, { usuarioId }) };
}

/** El administrador corrige el nombre de un estudiante (ya validado con validarNombre). Con "Deshacer" de 8 s. */
export async function corregirNombreEstudiante(
  adminId: number,
  usuarioId: number,
  nombre: string,
  guardar = true,
): Promise<{ estado: 'ok'; nombre: string; deshacer: string | null } | { estado: 'no-encontrado' }> {
  const u = await fila("SELECT nombre FROM usuarios WHERE id = ? AND rol = 'estudiante'", [usuarioId]);
  if (!u) return { estado: 'no-encontrado' };
  if (!guardar || u.nombre === nombre) return { estado: 'ok', nombre, deshacer: null };
  await ejecutar("UPDATE usuarios SET nombre = ? WHERE id = ? AND rol = 'estudiante'", [nombre, usuarioId]);
  return { estado: 'ok', nombre, deshacer: await crearDeshacer(adminId, 'nombre', { usuarioId, nombre: u.nombre }) };
}

// ─── Paginación del administrador (LIMIT/OFFSET en MySQL) ──────────

/** Filas por página en las listas grandes del administrador (Usuarios y Certificados). */
export const POR_PAGINA_ADMIN = 20;

export interface PaginaAdmin<T> {
  items: T[];
  /** Total de filas que cumplen la búsqueda (y el filtro). */
  total: number;
  /** Página pedida, ajustada a 1…paginas. */
  pagina: number;
  paginas: number;
  porPagina: number;
}

/** "%texto%" para LIKE, con %, _ y \ escapados (se buscan tal cual). La collation ai_ci ignora tildes y mayúsculas. */
function patronLike(q: string): string {
  return `%${q.replace(/[\\%_]/g, (c) => '\\' + c)}%`;
}

/** Ajusta la página a 1…paginas (una página fuera de rango muestra la última) y calcula el OFFSET. */
function rangoPagina(total: number, pagina: number, porPagina: number) {
  const paginas = Math.max(1, Math.ceil(total / porPagina));
  const actual = Math.min(Math.max(1, Math.floor(pagina) || 1), paginas);
  return { paginas, pagina: actual, offset: (actual - 1) * porPagina };
}

/**
 * Estudiantes, del más reciente al más antiguo, de a 20 por página. Sin contraseñas.
 * `q` busca en el nombre o el correo (en el servidor, combinada con la paginación).
 */
export type EstadoCuentaFiltro = '' | 'activas' | 'desactivadas';
export type OrdenUsuarios = 'registro' | 'acceso' | 'aprobados';
const ORDEN_USUARIOS: Record<OrdenUsuarios, string> = {
  registro: 'u.creado_en DESC, u.id DESC',
  acceso: 'ultimo IS NULL, ultimo DESC, u.id DESC', // quien nunca entró, al final
  aprobados: 'aprobados DESC, ultimo IS NULL, ultimo DESC, u.id DESC',
};

export async function listarEstudiantesAdmin(
  {
    q = '',
    pagina = 1,
    porPagina = POR_PAGINA_ADMIN,
    estado = '',
    orden = 'registro',
  }: { q?: string; pagina?: number; porPagina?: number; estado?: EstadoCuentaFiltro; orden?: OrdenUsuarios } = {},
): Promise<PaginaAdmin<UsuarioAdmin> & { conteos: { todas: number; activas: number; desactivadas: number } }> {
  const busqueda = q.trim();
  const base = busqueda ? "u.rol = 'estudiante' AND (u.nombre LIKE ? OR u.correo LIKE ?)" : "u.rol = 'estudiante'";
  const paramsBase: Valor[] = busqueda ? [patronLike(busqueda), patronLike(busqueda)] : [];
  const c = await fila(`SELECT COUNT(*) AS todas, COALESCE(SUM(u.activo), 0) AS activas FROM usuarios u WHERE ${base}`, paramsBase);
  const conteos = { todas: Number(c?.todas ?? 0), activas: Number(c?.activas ?? 0), desactivadas: Number(c?.todas ?? 0) - Number(c?.activas ?? 0) };
  const condicion = estado === 'activas' ? `${base} AND u.activo = TRUE` : estado === 'desactivadas' ? `${base} AND u.activo = FALSE` : base;
  const params = paramsBase;
  const total = estado === 'activas' ? conteos.activas : estado === 'desactivadas' ? conteos.desactivadas : conteos.todas;
  const rango = rangoPagina(total, pagina, porPagina);
  const lista = await filas(
    `SELECT u.id, u.nombre, u.correo, u.creado_en, u.activo,
            (SELECT COUNT(*) FROM inscripciones i WHERE i.usuario_id = u.id) AS cursos,
            (SELECT COUNT(DISTINCT e.curso_id) FROM intentos_evaluacion ie JOIN evaluaciones e ON e.id = ie.evaluacion_id AND e.modulo_id IS NULL
              WHERE ie.usuario_id = u.id AND ie.nota >= e.nota_minima) AS aprobados,
            (SELECT COUNT(*) FROM certificados ce WHERE ce.usuario_id = u.id AND ce.estado = 'valido') AS certificados,
            (SELECT MAX(COALESCE(i.ultimo_acceso, i.inscrito_en)) FROM inscripciones i WHERE i.usuario_id = u.id) AS ultimo
       FROM usuarios u
      WHERE ${condicion}
      ORDER BY ${ORDEN_USUARIOS[orden] ?? ORDEN_USUARIOS.registro}
      LIMIT ? OFFSET ?`,
    [...params, porPagina, rango.offset],
  );
  const items = lista.map((f) => ({
    id: f.id,
    nombre: f.nombre,
    correo: f.correo,
    registradoEn: f.creado_en,
    cursos: Number(f.cursos),
    aprobados: Number(f.aprobados),
    certificados: Number(f.certificados),
    ultimoAcceso: f.ultimo ?? null,
    activo: Boolean(f.activo),
  }));
  return { items, total, pagina: rango.pagina, paginas: rango.paginas, porPagina, conteos };
}

export interface ResumenAdmin {
  cursos: { publicados: number; programados: number; deshabilitados: number };
  estudiantes: number;
  inscripciones: number;
  certificados: { validos: number; anulados: number };
}

/** Cifras del Panel (y de la franja de resumen de cada pantalla del administrador). */
export async function resumenAdmin(): Promise<ResumenAdmin> {
  const f = (await fila(
    `SELECT
       (SELECT COUNT(*) FROM cursos c WHERE c.estado = 'publicado' AND c.fecha_publicacion <= CURDATE()) AS publicados,
       (SELECT COUNT(*) FROM cursos c WHERE c.estado = 'publicado' AND c.fecha_publicacion > CURDATE()) AS programados,
       (SELECT COUNT(*) FROM cursos c WHERE c.estado = 'borrador') AS deshabilitados,
       (SELECT COUNT(*) FROM usuarios WHERE rol = 'estudiante') AS estudiantes,
       (SELECT COUNT(*) FROM inscripciones) AS inscripciones,
       (SELECT COUNT(*) FROM certificados WHERE estado = 'valido') AS validos,
       (SELECT COUNT(*) FROM certificados WHERE estado = 'anulado') AS anulados`,
  ))!;
  return {
    cursos: { publicados: Number(f.publicados), programados: Number(f.programados), deshabilitados: Number(f.deshabilitados) },
    estudiantes: Number(f.estudiantes),
    inscripciones: Number(f.inscripciones),
    certificados: { validos: Number(f.validos), anulados: Number(f.anulados) },
  };
}
