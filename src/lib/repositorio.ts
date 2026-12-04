// ÚNICO punto de acceso a los datos de AulaViva.
//
// Todo vive en MySQL (base "aulaviva", tablas de db/00_schema.sql) y cada función hace consultas
// parametrizadas (con "?", nunca texto pegado) por el pool de src/lib/db.ts.
// Sin tabla todavía (quedan fuera de la base):
//   · qué avisos de Notificaciones ya leyó cada estudiante (en memoria: se pierde al reiniciar).

import { randomInt } from 'node:crypto';
import type { Pool, PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { db } from './db';
import { normalizarBusqueda } from './validacion';
import { idiomaInterfaz, tituloLocal } from './contexto';
import { t, type Idioma } from '../i18n';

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
  titulo: string;
  duracionMin: number;
  /** ID del video de YouTube (11 caracteres), ya extraído del enlace. */
  video: string;
  documento: string | null;
}

export interface ModuloNuevo {
  titulo: string;
  clases: ClaseNueva[];
}

export interface PreguntaNueva {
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
  color: string;
  icono: IconoCurso;
  instructor: { nombre: string; rol: string; bio: string };
  temas: string[];
  modulos: Modulo[];
  totalClases: number;
  evaluacion: { notaMinima: number; intentos: number };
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
  color: string;
  icono: IconoCurso;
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
  } | null;
  otros: { titulo: string; tituloLang: Idioma; slug: string; porcentaje: number }[];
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
  ultimaClase: Clase;
  ultimoAcceso: Date;
}

export interface MiCurso extends Avance {
  /** En el idioma elegido si la base lo tiene (titulo_qu / titulo_en); si no, el original (tituloLang = 'es'). */
  titulo: string;
  tituloLang: Idioma;
  categoria: Categoria;
  color: string;
  icono: IconoCurso;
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
  return { id: f.id, nombre: f.nombre, correo: f.correo, passwordHash: f.password_hash, rol: f.rol, creadoEn: f.creado_en };
}

export async function buscarUsuarioPorCorreo(correo: string): Promise<Usuario | null> {
  const f = await fila('SELECT id, nombre, correo, password_hash, rol, creado_en FROM usuarios WHERE correo = ?', [correo]);
  return f && aUsuario(f);
}

export async function buscarUsuarioPorId(id: number): Promise<Usuario | null> {
  const f = await fila('SELECT id, nombre, correo, password_hash, rol, creado_en FROM usuarios WHERE id = ?', [id]);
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
            u.id, u.nombre, u.correo, u.password_hash, u.rol, u.creado_en
       FROM sesiones s JOIN usuarios u ON u.id = s.usuario_id
      WHERE s.id = ?`,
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
            c.etiqueta, c.color, c.icono, c.instructor, ${COLUMNAS_EVALUACION}
       FROM cursos c
       JOIN categorias cat ON cat.id = c.categoria_id
       LEFT JOIN evaluaciones e ON e.curso_id = c.id AND e.modulo_id IS NULL
      WHERE ${condicion}
      ORDER BY c.id`,
    params,
  );
  if (cursos.length === 0) return [];
  const ids = cursos.map((c) => c.id as number);
  const modulos = await filas('SELECT id, curso_id, numero, titulo FROM modulos WHERE curso_id IN (?) ORDER BY curso_id, numero', [ids]);
  const clases = await filas(
    `SELECT cl.id, cl.modulo_id, cl.codigo, cl.titulo, cl.duracion_min
       FROM clases cl JOIN modulos m ON m.id = cl.modulo_id
      WHERE m.curso_id IN (?)
      ORDER BY m.curso_id, cl.posicion`,
    [ids],
  );
  const clasesPorModulo = new Map<number, Clase[]>();
  for (const cl of clases) {
    const lista = clasesPorModulo.get(cl.modulo_id) ?? [];
    lista.push(aClase(cl));
    clasesPorModulo.set(cl.modulo_id, lista);
  }
  const modulosPorCurso = new Map<number, Modulo[]>();
  for (const m of modulos) {
    const lista = modulosPorCurso.get(m.curso_id) ?? [];
    lista.push({ numero: m.numero, titulo: m.titulo, clases: clasesPorModulo.get(m.id) ?? [] });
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
      etiqueta: c.etiqueta ?? null,
      color: c.color,
      icono: c.icono,
      instructor: { nombre: c.instructor, rol: t(idiomaInterfaz(), 'curso.canalYoutube'), bio: '' },
      temas: titulosModulos,
      modulos: mods,
      totalClases: mods.reduce((s, m) => s + m.clases.length, 0),
      evaluacion: { notaMinima: c.nota_minima, intentos: c.intentos_max },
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

/** El curso de la portada pública: el primer destacado (o el primero del catálogo). */
export async function cursoDestacado(): Promise<Curso | null> {
  const f = await fila(`SELECT c.id FROM cursos c WHERE ${EN_CATALOGO} ORDER BY c.etiqueta = 'destacado' DESC, c.id LIMIT 1`);
  return f ? cursoPorId(f.id) : null;
}

/** Act. 24: ¿existe un curso con este id? (si no, /evaluacion/[id] y /resultado/[id] muestran la 404). */
export async function existeCurso(id: number): Promise<boolean> {
  return (await fila(`SELECT 1 FROM cursos c WHERE c.id = ? AND ${VISIBLE}`, [id])) !== null;
}

// ─── Inscripciones y avance ────────────────────────────────────────

/** Avance (y datos de la tarjeta) de las inscripciones del estudiante, del último abierto al más antiguo. */
async function avancesDe(usuarioId: number, cursoId?: number): Promise<MiCurso[]> {
  const lista = await filas(
    `SELECT i.curso_id, c.slug, c.titulo, c.titulo_qu, c.titulo_en, cat.slug AS categoria, c.color, c.icono,
            COALESCE(i.ultimo_acceso, i.inscrito_en) AS ultimo_acceso,
            (SELECT COUNT(*) FROM clases cl JOIN modulos m ON m.id = cl.modulo_id WHERE m.curso_id = i.curso_id) AS total,
            (SELECT COUNT(*) FROM progreso_clases p JOIN clases cl ON cl.id = p.clase_id JOIN modulos m ON m.id = cl.modulo_id
              WHERE m.curso_id = i.curso_id AND p.usuario_id = i.usuario_id) AS completadas,
            (SELECT MAX(ie.nota) FROM intentos_evaluacion ie
              WHERE ie.usuario_id = i.usuario_id AND ie.evaluacion_id = e.id AND ie.enviado_en IS NOT NULL) AS nota,
            (SELECT COUNT(*) FROM intentos_evaluacion ie
              WHERE ie.usuario_id = i.usuario_id AND ie.evaluacion_id = e.id AND ie.enviado_en IS NOT NULL) AS enviados,
            ${COLUMNAS_EVALUACION},
            uc.id, uc.codigo, uc.titulo AS clase_titulo, uc.duracion_min
       FROM inscripciones i
       JOIN cursos c ON c.id = i.curso_id
       JOIN categorias cat ON cat.id = c.categoria_id
       LEFT JOIN evaluaciones e ON e.curso_id = c.id AND e.modulo_id IS NULL
       LEFT JOIN clases uc ON uc.id = COALESCE(i.ultima_clase_id,
            (SELECT cl.id FROM clases cl JOIN modulos m ON m.id = cl.modulo_id WHERE m.curso_id = i.curso_id ORDER BY cl.posicion LIMIT 1))
      WHERE i.usuario_id = ? AND ${VISIBLE} ${cursoId === undefined ? '' : 'AND i.curso_id = ?'}
      ORDER BY ultimo_acceso DESC, i.id DESC`,
    cursoId === undefined ? [usuarioId] : [usuarioId, cursoId],
  );
  return lista
    .filter((f) => f.id !== null) // curso sin clases: no hay nada que mostrar
    .map((f): MiCurso => {
      const nota = f.nota === null ? null : Number(f.nota);
      const aprobado = nota !== null && nota >= f.nota_minima;
      return {
        cursoId: f.curso_id,
        slug: f.slug,
        completadas: f.completadas,
        total: f.total,
        porcentaje: f.total ? Math.floor((f.completadas / f.total) * 100) : 0,
        aprobado,
        nota,
        tieneEvaluacion: f.preguntas > 0,
        sinIntentos: !aprobado && f.preguntas > 0 && f.enviados >= f.intentos_max,
        ultimaClase: { id: f.id, codigo: f.codigo, titulo: f.clase_titulo, duracionMin: f.duracion_min },
        ultimoAcceso: f.ultimo_acceso,
        ...tituloLocal({ titulo: f.titulo, titulo_qu: f.titulo_qu, titulo_en: f.titulo_en }),
        categoria: f.categoria,
        color: f.color,
        icono: f.icono,
      };
    });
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
  const modulos = await filas(
    `SELECT m.numero, COUNT(cl.id) AS total, COUNT(p.clase_id) AS hechas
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
    if (m.hechas >= m.total) estado = 'completado';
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
  const listo = actual.completadas >= actual.total && actual.tieneEvaluacion;
  ruta.push({ nombre: t(idiomaInterfaz(), 'inicio.evaluacion'), estado: listo ? 'en-curso' : 'bloqueada' });

  // Próximo certificado: el curso más avanzado que aún puede dar certificado (sin aprobar, con evaluación
  // por delante o clases por ver, y con intentos). A igual avance, el que abrió último.
  const candidatos = avances.filter((a) => !a.sinIntentos && (a.tieneEvaluacion || a.completadas < a.total));
  const proximo = [...candidatos].sort((a, b) => b.porcentaje - a.porcentaje)[0];
  const puedeRendir = (a: MiCurso) => a.tieneEvaluacion && a.completadas >= a.total;

  return {
    continuar: {
      cursoId: actual.cursoId,
      titulo: actual.titulo,
      tituloLang: actual.tituloLang,
      clase: { id: actual.ultimaClase.id, etiqueta: t(idiomaInterfaz(), 'inicio.clase', { codigo: actual.ultimaClase.codigo }), titulo: actual.ultimaClase.titulo },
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
        }
      : null,
    otros: avances.slice(1, 5).map((a) => ({ titulo: a.titulo, tituloLang: a.tituloLang, slug: a.slug, porcentaje: a.porcentaje })),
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
  const evaluaciones: Pendiente[] = avances
    .filter((a) => a.tieneEvaluacion && a.completadas >= a.total && !a.sinIntentos)
    .map((a) => ({
      tipo: 'evaluacion',
      etiqueta: t(ui, 'semana.evaluacionPendiente'),
      titulo: t(ui, 'semana.evaluacionFinal'),
      tituloLang: ui,
      curso: a.titulo,
      cursoLang: a.tituloLang,
      href: `/evaluacion/${a.cursoId}`,
    }));
  const enCurso = avances.filter((a) => a.completadas < a.total);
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

// ─── Clase ─────────────────────────────────────────────────────────
// En MySQL: clases y progreso_clases (usuario_id, clase_id, completada_en).

export interface ClaseVista {
  curso: { id: number; slug: string; titulo: string; tituloLang: Idioma };
  modulo: { numero: number; titulo: string };
  clase: Clase & { descripcion: string };
  anterior: Clase | null;
  siguiente: Clase | null;
  completada: boolean;
  /** El video se ve embebido desde YouTube (con sus subtítulos); no se descarga. */
  video: { youtubeId: string };
}

export interface IndiceCurso {
  modulos: { numero: number; titulo: string; completado: boolean; clases: (Clase & { completada: boolean })[] }[];
  completadas: number;
  total: number;
  porcentaje: number;
  /** `existe`: el curso ya tiene evaluación con preguntas (si no, nunca se habilita). */
  evaluacion: { existe: boolean; habilitada: boolean; aprobada: boolean; intentosUsados: number; intentosMax: number };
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

/**
 * La clase para un estudiante. Si está inscrito, la marca como última vista
 * ("Continuar" de Mis cursos lleva aquí).
 */
export async function claseParaEstudiante(
  usuarioId: number,
  claseId: number,
): Promise<
  | { estado: 'ok'; vista: ClaseVista }
  | { estado: 'no-encontrada' }
  | { estado: 'no-inscrito'; curso: { slug: string; titulo: string; tituloLang: Idioma } }
> {
  const hallada = await buscarClase(claseId);
  if (!hallada) return { estado: 'no-encontrada' };
  const { curso, modulo, clase, lista, youtubeId } = hallada;
  const local = tituloDeCurso(curso);
  if (!(await estaInscrito(usuarioId, curso.id))) return { estado: 'no-inscrito', curso: { slug: curso.slug, titulo: local.titulo, tituloLang: local.tituloLang } };
  await ejecutar('UPDATE inscripciones SET ultima_clase_id = ?, ultimo_acceso = NOW() WHERE usuario_id = ? AND curso_id = ?', [
    clase.id,
    usuarioId,
    curso.id,
  ]);
  const completada = (await fila('SELECT 1 FROM progreso_clases WHERE usuario_id = ? AND clase_id = ?', [usuarioId, clase.id])) !== null;
  const i = lista.findIndex((c) => c.id === clase.id);
  return {
    estado: 'ok',
    vista: {
      curso: { id: curso.id, slug: curso.slug, titulo: local.titulo, tituloLang: local.tituloLang },
      modulo: { numero: modulo.numero, titulo: modulo.titulo },
      clase: {
        ...clase,
        descripcion: t(idiomaInterfaz(), 'clase.descripcion', { codigo: clase.codigo, curso: local.titulo, modulo: modulo.titulo, instructor: curso.instructor.nombre }),
      },
      anterior: lista[i - 1] ?? null,
      siguiente: lista[i + 1] ?? null,
      completada,
      video: { youtubeId },
    },
  };
}

/** Id de la evaluación final del curso (modulo_id NULL); null si el curso no tiene evaluación. */
async function evaluacionFinalId(cursoId: number): Promise<number | null> {
  const f = await fila('SELECT id FROM evaluaciones WHERE curso_id = ? AND modulo_id IS NULL', [cursoId]);
  return f ? (f.id as number) : null;
}

/** Intentos enviados del estudiante en la evaluación final de ese curso. */
async function intentosEnviados(usuarioId: number, cursoId: number): Promise<number> {
  const f = await fila(
    `SELECT COUNT(*) AS n FROM intentos_evaluacion ie JOIN evaluaciones e ON e.id = ie.evaluacion_id AND e.modulo_id IS NULL
      WHERE ie.usuario_id = ? AND e.curso_id = ? AND ie.enviado_en IS NOT NULL`,
    [usuarioId, cursoId],
  );
  return Number(f?.n ?? 0);
}

/** Índice del curso con lo que completó el estudiante (null si no está inscrito). */
export async function indiceDelCurso(usuarioId: number, cursoId: number): Promise<IndiceCurso | null> {
  const curso = await cursoPorId(cursoId);
  const avance = curso && (await avanceEnCurso(usuarioId, cursoId));
  if (!curso || !avance) return null;
  const hechas = await completadasEn(usuarioId, cursoId);
  return {
    modulos: curso.modulos.map((m) => ({
      numero: m.numero,
      titulo: m.titulo,
      completado: m.clases.every((c) => hechas.has(c.id)),
      clases: m.clases.map((c) => ({ ...c, completada: hechas.has(c.id) })),
    })),
    completadas: avance.completadas,
    total: avance.total,
    porcentaje: avance.porcentaje,
    evaluacion: {
      existe: curso.tieneEvaluacion,
      habilitada: curso.tieneEvaluacion && avance.completadas >= avance.total,
      aprobada: avance.aprobado,
      intentosUsados: await intentosEnviados(usuarioId, cursoId),
      intentosMax: curso.evaluacion.intentos,
    },
  };
}

/** Marca la clase como completada (no se duplica: clave primaria usuario + clase). */
export async function marcarCompletada(
  usuarioId: number,
  claseId: number,
): Promise<{ estado: 'ok'; cursoId: number; indice: IndiceCurso; siguiente: Clase | null } | { estado: 'no-encontrada' | 'no-inscrito' }> {
  const hallada = await buscarClase(claseId);
  if (!hallada) return { estado: 'no-encontrada' };
  const cursoId = hallada.curso.id;
  if (!(await estaInscrito(usuarioId, cursoId))) return { estado: 'no-inscrito' };
  await ejecutar('INSERT IGNORE INTO progreso_clases (usuario_id, clase_id) VALUES (?, ?)', [usuarioId, claseId]);
  await ejecutar('UPDATE inscripciones SET ultimo_acceso = NOW() WHERE usuario_id = ? AND curso_id = ?', [usuarioId, cursoId]);
  const hechas = await completadasEn(usuarioId, cursoId);
  const i = hallada.lista.findIndex((c) => c.id === claseId);
  // La siguiente sin completar (después de esta; si no hay, la primera pendiente).
  const siguiente =
    hallada.lista.slice(i + 1).find((c) => !hechas.has(c.id)) ?? hallada.lista.find((c) => !hechas.has(c.id)) ?? null;
  return { estado: 'ok', cursoId, indice: (await indiceDelCurso(usuarioId, cursoId))!, siguiente };
}

// ─── Evaluación ────────────────────────────────────────────────────
// Reglas (CLAUDE.md §8): se habilita al 100 % de clases, nota mínima 14/20, 3 intentos, vale la mejor nota.

export type EstadoEvaluacion =
  | 'disponible'
  | 'no-encontrada'
  | 'no-inscrito'
  | 'bloqueada'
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

export interface IntentoAbierto {
  id: number;
  numero: number;
  intentosMax: number;
  notaMinima: number;
  curso: CursoBreve;
  preguntas: Pregunta[];
  respuestas: (number | null)[];
}

export interface ResumenEvaluacion {
  estado: EstadoEvaluacion;
  curso: CursoBreve | null;
  completadas: number;
  total: number;
  intentosUsados: number;
  intentosMax: number;
  continuarClaseId: number | null;
}

/** Preguntas (con sus opciones en orden A–D y la correcta) de la evaluación del curso. */
async function preguntasDe(cursoId: number): Promise<PreguntaInterna[]> {
  const preguntas = await filas(
    `SELECT p.id, p.numero, p.clase_id, p.enunciado FROM preguntas p JOIN evaluaciones e ON e.id = p.evaluacion_id
      WHERE e.curso_id = ? AND e.modulo_id IS NULL ORDER BY p.numero`,
    [cursoId],
  );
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

/** Si el estudiante puede rendir la evaluación y, si no, por qué. */
export async function estadoEvaluacion(usuarioId: number, cursoId: number): Promise<ResumenEvaluacion> {
  const curso = await cursoPorId(cursoId);
  const vacio = { completadas: 0, total: 0, intentosUsados: 0, intentosMax: 3, continuarClaseId: null };
  if (!curso) return { estado: 'no-encontrada', curso: null, ...vacio };
  const datosCurso = { id: curso.id, slug: curso.slug, ...tituloDeCurso(curso) };
  const avance = await avanceEnCurso(usuarioId, cursoId);
  if (!avance) return { estado: 'no-inscrito', curso: datosCurso, ...vacio };
  const usados = await intentosEnviados(usuarioId, cursoId);
  const hechas = await completadasEn(usuarioId, cursoId);
  const pendiente = clasesDe(curso).find((c) => !hechas.has(c.id));
  let estado: EstadoEvaluacion = 'disponible';
  if (avance.aprobado) estado = 'aprobada';
  else if (!curso.tieneEvaluacion) estado = 'sin-evaluacion';
  else if (avance.completadas < avance.total) estado = 'bloqueada';
  else if (usados >= curso.evaluacion.intentos) estado = 'sin-intentos';
  return {
    estado,
    curso: datosCurso,
    completadas: avance.completadas,
    total: avance.total,
    intentosUsados: usados,
    intentosMax: curso.evaluacion.intentos,
    continuarClaseId: (pendiente ?? avance.ultimaClase).id,
  };
}

/** Respuestas guardadas de un intento como índice de opción (0–3) por pregunta, o null si no respondió. */
async function respuestasComoIndices(intentoId: number, preguntas: PreguntaInterna[]): Promise<(number | null)[]> {
  const guardadas = await filas('SELECT pregunta_id, opcion_id FROM respuestas WHERE intento_id = ?', [intentoId]);
  return preguntas.map((p) => {
    const r = guardadas.find((g) => g.pregunta_id === p.id);
    if (!r || r.opcion_id === null) return null;
    const k = p.opcionIds.indexOf(r.opcion_id);
    return k >= 0 ? k : null;
  });
}

/** Retoma el intento sin enviar o abre uno nuevo (si puede rendir). */
export async function abrirIntento(
  usuarioId: number,
  cursoId: number,
): Promise<{ resumen: ResumenEvaluacion; intento: IntentoAbierto | null }> {
  const resumen = await estadoEvaluacion(usuarioId, cursoId);
  if (resumen.estado !== 'disponible') return { resumen, intento: null };
  const curso = (await cursoPorId(cursoId))!;
  const preguntas = await preguntasDe(cursoId);
  const evaluacionId = await evaluacionFinalId(cursoId);
  if (evaluacionId === null) return { resumen: { ...resumen, estado: 'sin-evaluacion' }, intento: null };
  const buscarAbierto = () =>
    fila('SELECT id, numero FROM intentos_evaluacion WHERE usuario_id = ? AND evaluacion_id = ? AND enviado_en IS NULL ORDER BY numero DESC LIMIT 1', [
      usuarioId,
      evaluacionId,
    ]);
  let abierto = await buscarAbierto();
  if (!abierto) {
    // INSERT IGNORE: si dos pestañas abren a la vez, el índice único (usuario, evaluación, número) evita el duplicado.
    await ejecutar('INSERT IGNORE INTO intentos_evaluacion (usuario_id, curso_id, evaluacion_id, numero) VALUES (?, ?, ?, ?)', [
      usuarioId,
      cursoId,
      evaluacionId,
      resumen.intentosUsados + 1,
    ]);
    abierto = await buscarAbierto();
    if (!abierto) return { resumen: { ...resumen, estado: 'sin-intentos' }, intento: null };
  }
  return {
    resumen,
    intento: {
      id: abierto.id,
      numero: abierto.numero,
      intentosMax: curso.evaluacion.intentos,
      notaMinima: curso.evaluacion.notaMinima,
      curso: resumen.curso!,
      preguntas: preguntas.map(({ numero, enunciado, opciones }) => ({ numero, enunciado, opciones })),
      respuestas: await respuestasComoIndices(abierto.id, preguntas),
    },
  };
}

/** El intento, solo si es de ese estudiante. */
async function intentoDe(usuarioId: number, intentoId: number): Promise<Fila | null> {
  return fila('SELECT id, curso_id, numero, enviado_en FROM intentos_evaluacion WHERE id = ? AND usuario_id = ?', [intentoId, usuarioId]);
}

/** Respuestas guardadas de un intento (para retomarlo). */
export async function respuestasDeIntento(usuarioId: number, intentoId: number): Promise<(number | null)[] | null> {
  const intento = await intentoDe(usuarioId, intentoId);
  if (!intento) return null;
  return respuestasComoIndices(intento.id, await preguntasDe(intento.curso_id));
}

/** Autoguardado de una respuesta (pregunta 1–N, opción 0–3). */
export async function guardarRespuesta(
  usuarioId: number,
  intentoId: number,
  pregunta: number,
  opcion: number,
): Promise<'ok' | 'no-encontrado' | 'enviado' | 'invalida'> {
  const intento = await intentoDe(usuarioId, intentoId);
  if (!intento) return 'no-encontrado';
  if (intento.enviado_en) return 'enviado';
  const q = (await preguntasDe(intento.curso_id))[pregunta - 1];
  if (!q || !Number.isInteger(opcion) || opcion < 0 || opcion >= q.opcionIds.length) return 'invalida';
  const opcionId = q.opcionIds[opcion];
  await ejecutar(
    'INSERT INTO respuestas (intento_id, pregunta_id, opcion_id) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE opcion_id = ?',
    [intento.id, q.id, opcionId, opcionId],
  );
  return 'ok';
}

/** Envía el intento: calcula la nota (sin responder = incorrecta). Vale la mejor nota de todos los intentos. */
export async function enviarIntento(
  usuarioId: number,
  intentoId: number,
): Promise<{ estado: 'ok'; cursoId: number; nota: number; aprobado: boolean } | { estado: 'no-encontrado' | 'enviado' }> {
  const intento = await intentoDe(usuarioId, intentoId);
  if (!intento) return { estado: 'no-encontrado' };
  if (intento.enviado_en) return { estado: 'enviado' };
  const cursoId: number = intento.curso_id;
  const preguntas = await preguntasDe(cursoId);
  const respuestas = await respuestasComoIndices(intento.id, preguntas);
  const correctas = preguntas.filter((q, i) => respuestas[i] === q.correcta).length;
  const nota = preguntas.length ? Math.round((correctas / preguntas.length) * 20) : 0;
  // "enviado_en IS NULL": si llegan dos envíos a la vez, solo cuenta el primero.
  const r = await ejecutar(
    'UPDATE intentos_evaluacion SET enviado_en = NOW(), correctas = ?, nota = ? WHERE id = ? AND enviado_en IS NULL',
    [correctas, nota, intento.id],
  );
  if (r.affectedRows === 0) return { estado: 'enviado' };
  await ejecutar('UPDATE inscripciones SET ultimo_acceso = NOW() WHERE usuario_id = ? AND curso_id = ?', [usuarioId, cursoId]);
  const curso = await cursoPorId(cursoId);
  return { estado: 'ok', cursoId, nota, aprobado: nota >= (curso?.evaluacion.notaMinima ?? 14) };
}

export interface ResultadoEvaluacion {
  curso: CursoBreve;
  ultimo: { numero: number; correctas: number; total: number; nota: number; enviadoEn: Date };
  mejorNota: number;
  aprobado: boolean;
  notaMinima: number;
  intentosUsados: number;
  intentosMax: number;
  porcentajeContenido: number;
  certificado: string | null;
  /** Clases para repasar: una por clase de la que salió alguna pregunta fallada en el último intento (en orden de pregunta). */
  repasar: ClaseParaRepasar[];
}

export interface ClaseParaRepasar {
  /** Números de las preguntas falladas que salen de esta clase. */
  preguntas: number[];
  clase: { id: number; codigo: string; titulo: string };
}

/** Resultado del último intento enviado (null si aún no rinde la evaluación). */
export async function resultadoEvaluacion(usuarioId: number, cursoId: number): Promise<ResultadoEvaluacion | null> {
  const curso = await cursoPorId(cursoId);
  const avance = curso && (await avanceEnCurso(usuarioId, cursoId));
  if (!curso || !avance) return null;
  const enviados = await filas(
    `SELECT ie.id, ie.numero, ie.correctas, ie.nota, ie.enviado_en FROM intentos_evaluacion ie
       JOIN evaluaciones e ON e.id = ie.evaluacion_id AND e.modulo_id IS NULL
      WHERE ie.usuario_id = ? AND e.curso_id = ? AND ie.enviado_en IS NOT NULL ORDER BY ie.enviado_en DESC, ie.numero DESC`,
    [usuarioId, cursoId],
  );
  const ultimo = enviados[0];
  if (!ultimo) return null;
  const mejorNota = Math.max(...enviados.map((x) => Number(x.nota)));
  const preguntas = await preguntasDe(cursoId);
  const total = preguntas.length;
  // Sin responder también cuenta como fallada (igual que en la nota).
  const respuestas = await respuestasComoIndices(ultimo.id, preguntas);
  const clases = new Map(clasesDe(curso).map((c) => [c.id, c]));
  const repasar: ClaseParaRepasar[] = [];
  preguntas.forEach((q, i) => {
    const clase = q.claseId === null ? undefined : clases.get(q.claseId);
    if (respuestas[i] === q.correcta || !clase) return;
    const ya = repasar.find((r) => r.clase.id === clase.id);
    if (ya) ya.preguntas.push(q.numero);
    else repasar.push({ preguntas: [q.numero], clase: { id: clase.id, codigo: clase.codigo, titulo: clase.titulo } });
  });
  const cert = await fila("SELECT codigo FROM certificados WHERE usuario_id = ? AND curso_id = ? AND estado = 'valido'", [usuarioId, cursoId]);
  return {
    curso: { id: curso.id, slug: curso.slug, ...tituloDeCurso(curso) },
    ultimo: { numero: ultimo.numero, correctas: ultimo.correctas, total, nota: Number(ultimo.nota), enviadoEn: ultimo.enviado_en },
    mejorNota,
    aprobado: mejorNota >= curso.evaluacion.notaMinima,
    notaMinima: curso.evaluacion.notaMinima,
    intentosUsados: enviados.length,
    intentosMax: curso.evaluacion.intentos,
    porcentajeContenido: avance.porcentaje,
    certificado: cert?.codigo ?? null,
    repasar,
  };
}

/** Preguntas de un curso sin las respuestas correctas (solo para las demostraciones de /estados). */
export async function preguntasPublicas(
  cursoId: number,
): Promise<{ curso: CursoBreve; preguntas: Pregunta[] } | null> {
  const curso = await cursoPorId(cursoId);
  const preguntas = curso ? await preguntasDe(cursoId) : [];
  if (!curso || preguntas.length === 0) return null;
  return {
    curso: { id: curso.id, slug: curso.slug, ...tituloDeCurso(curso) },
    preguntas: preguntas.map(({ numero, enunciado, opciones }) => ({ numero, enunciado, opciones })),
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
  curso: { id: number; slug: string; titulo: string; horas: number; color: string; icono: IconoCurso };
}

const SELECT_CERTIFICADO = `
  SELECT ce.codigo, ce.usuario_id, ce.curso_id, ce.nombre, ce.emitido_en, ce.estado, ce.motivo, ce.anulado_por, ce.anulado_en,
         c.slug, c.titulo, c.horas, c.color, c.icono
    FROM certificados ce JOIN cursos c ON c.id = ce.curso_id`;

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
    curso: { id: f.curso_id, slug: f.slug, titulo: f.titulo, horas: f.horas, color: f.color, icono: f.icono },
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
    } else if (a.tieneEvaluacion && a.completadas >= a.total && !a.sinIntentos) {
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
): Promise<{ estado: 'ok'; certificado: CertificadoAdmin } | { estado: 'no-encontrado' } | { estado: 'ya-anulado'; certificado: CertificadoAdmin }> {
  const buscar = () => fila(`${SELECT_CERTIFICADO_ADMIN} WHERE ce.codigo = ?`, [codigo]);
  const actual = await buscar();
  if (!actual) return { estado: 'no-encontrado' };
  if (actual.estado === 'anulado') return { estado: 'ya-anulado', certificado: aCertificadoAdmin(actual) };
  if (!guardar) {
    const admin = await buscarUsuarioPorId(adminId);
    return {
      estado: 'ok',
      certificado: { ...aCertificadoAdmin(actual), estado: 'anulado', motivo, anuladoEn: new Date(), anuladoPor: admin?.nombre ?? 'Administrador' },
    };
  }
  const r = await ejecutar(
    "UPDATE certificados SET estado = 'anulado', motivo = ?, anulado_por = ?, anulado_en = NOW() WHERE codigo = ? AND estado = 'valido'",
    [motivo, adminId, codigo],
  );
  const despues = (await buscar())!;
  if (r.affectedRows === 0) return { estado: 'ya-anulado', certificado: aCertificadoAdmin(despues) };
  return { estado: 'ok', certificado: aCertificadoAdmin(despues) };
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
): Promise<{ estado: 'ok'; curso: CursoAdmin | null } | { estado: 'no-encontrado' } | { estado: 'tiene-inscritos'; inscritos: number }> {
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
  await ejecutar('UPDATE cursos SET estado = ? WHERE id = ?', [accion === 'deshabilitar' ? 'borrador' : 'publicado', id]);
  return { estado: 'ok', curso: await buscar() };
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
export async function listarEstudiantesAdmin(
  { q = '', pagina = 1, porPagina = POR_PAGINA_ADMIN }: { q?: string; pagina?: number; porPagina?: number } = {},
): Promise<PaginaAdmin<UsuarioAdmin>> {
  const busqueda = q.trim();
  const condicion = busqueda ? "u.rol = 'estudiante' AND (u.nombre LIKE ? OR u.correo LIKE ?)" : "u.rol = 'estudiante'";
  const params: Valor[] = busqueda ? [patronLike(busqueda), patronLike(busqueda)] : [];
  const total = Number((await fila(`SELECT COUNT(*) AS n FROM usuarios u WHERE ${condicion}`, params))?.n ?? 0);
  const rango = rangoPagina(total, pagina, porPagina);
  const lista = await filas(
    `SELECT u.id, u.nombre, u.correo, u.creado_en,
            (SELECT COUNT(*) FROM inscripciones i WHERE i.usuario_id = u.id) AS cursos,
            (SELECT COUNT(DISTINCT e.curso_id) FROM intentos_evaluacion ie JOIN evaluaciones e ON e.id = ie.evaluacion_id AND e.modulo_id IS NULL
              WHERE ie.usuario_id = u.id AND ie.nota >= e.nota_minima) AS aprobados,
            (SELECT COUNT(*) FROM certificados ce WHERE ce.usuario_id = u.id AND ce.estado = 'valido') AS certificados,
            (SELECT MAX(COALESCE(i.ultimo_acceso, i.inscrito_en)) FROM inscripciones i WHERE i.usuario_id = u.id) AS ultimo
       FROM usuarios u
      WHERE ${condicion}
      ORDER BY u.creado_en DESC, u.id DESC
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
  }));
  return { items, total, pagina: rango.pagina, paginas: rango.paginas, porPagina };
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
