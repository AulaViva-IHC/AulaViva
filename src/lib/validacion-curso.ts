// Reglas de "Crear curso" compartidas entre el navegador (validar cada paso) y el
// servidor (POST /api/admin/cursos). Los números llegan como texto (valor de los campos).
// Cada error se identifica con una ruta: "titulo", "modulos.0.clases.1.duracionMin"…
// Los mensajes salen de i18n (rama validacionCurso) en el idioma que se pase (por defecto español).
import { t, type Idioma } from '../i18n';
import { extraerIdYoutube } from './youtube';

export type CategoriaId = 'tecnologia' | 'diseno' | 'negocios' | 'habilidades-blandas';
export type NivelId = 'basico' | 'intermedio' | 'avanzado';

/** Solo 4 categorías principales (Ley de Hick); los temas se buscan escribiendo. */
export const CATEGORIAS: readonly { id: CategoriaId; texto: string }[] = [
  { id: 'tecnologia', texto: 'Tecnología' },
  { id: 'diseno', texto: 'Diseño' },
  { id: 'negocios', texto: 'Negocios' },
  { id: 'habilidades-blandas', texto: 'Habilidades blandas' },
];

export const NIVELES: readonly { id: NivelId; texto: string }[] = [
  { id: 'basico', texto: 'Básico' },
  { id: 'intermedio', texto: 'Intermedio' },
  { id: 'avanzado', texto: 'Avanzado' },
];

/** Valor sugerido de "Requisitos previos" según el nivel. */
export const REQUISITO_SUGERIDO: Record<NivelId, string> = {
  basico: 'Ninguno',
  intermedio: 'Conocimientos básicos del tema',
  avanzado: 'Experiencia previa en el tema',
};

/** Reglas de negocio (CLAUDE.md §8): nota mínima 14/20 y 3 intentos. */
export const EVALUACION_SUGERIDA = { notaMinima: '14', intentos: '3', tiempoMin: '30' };

export const ARCHIVOS = {
  imagen: { extensiones: ['jpg', 'jpeg', 'png'], maxMB: 5, texto: 'una imagen JPG o PNG' },
  documento: { extensiones: ['pdf', 'docx', 'pptx'], maxMB: 50, texto: 'un PDF, DOCX o PPTX' },
} as const;
export type TipoArchivo = keyof typeof ARCHIVOS;

export const LIMITES = {
  titulo: 120,
  descripcion: 400,
  horas: [1, 200],
  duracion: [1, 300],
  nota: [0, 20],
  intentos: [1, 5],
  tiempo: [5, 180],
  tituloClase: 120,
  tituloModulo: 120,
  enunciado: 300,
  opcion: 150,
  modulos: 20,
  clases: 30,
  /** Por curso: el id de clase es curso × 100 + posición (db/00_schema.sql). */
  clasesCurso: 99,
  /** Mínimo razonable para publicar: los cursos del catálogo tienen entre 7 y 25 clases. */
  clasesMinimo: 3,
  enlace: 300,
  preguntas: 50,
  instructor: 100,
  requisitos: 150,
} as const;

// ─── Borrador: lo que se edita y se guarda en localStorage ─────────

export interface ClaseBorrador {
  id: string;
  titulo: string;
  duracionMin: string;
  /** Enlace de YouTube tal como lo pegó el administrador (se guarda solo su ID de 11 caracteres). */
  video: string | null;
  documento: string | null;
}
export interface ModuloBorrador {
  id: string;
  titulo: string;
  clases: ClaseBorrador[];
}
export interface PreguntaBorrador {
  id: string;
  enunciado: string;
  opciones: [string, string, string, string];
  correcta: number | null;
}
export interface CursoBorrador {
  titulo: string;
  descripcion: string;
  categoria: CategoriaId | '';
  nivel: NivelId;
  horas: string;
  imagen: string | null;
  modulos: ModuloBorrador[];
  evaluacion: { notaMinima: string; intentos: string; tiempoMin: string; preguntas: PreguntaBorrador[] };
  instructor: string;
  requisitos: string;
  fechaPublicacion: string;
}

export type Errores = Record<string, string>;

const entero = (valor: string) => (/^\d+$/.test(valor.trim()) ? Number(valor) : NaN);

/** Mensaje de validación de "Crear curso" en el idioma de la interfaz (rama validacionCurso). */
const v = (idioma: Idioma, clave: string, variables?: Record<string, string | number>) => t(idioma, `validacionCurso.${clave}`, variables);

function revisarEntero(valor: string, [min, max]: readonly [number, number], nombre: string, idioma: Idioma): string | null {
  const campo = v(idioma, nombre);
  if (!valor.trim()) return v(idioma, 'enteroFalta', { nombre: campo });
  const n = entero(valor);
  if (Number.isNaN(n)) return v(idioma, 'enteroNumeros', { nombre: campo });
  if (n < min || n > max) return v(idioma, 'rango', { min, max });
  return null;
}

/** Extensión válida para el tipo de archivo; devuelve el error o null. */
export function revisarArchivo(tipo: TipoArchivo, nombre: string, bytes?: number, idioma: Idioma = 'es'): string | null {
  const regla = ARCHIVOS[tipo];
  const ext = nombre.split('.').pop()?.toLowerCase() ?? '';
  if (!(regla.extensiones as readonly string[]).includes(ext)) return v(idioma, 'archivoTipo', { tipo: v(idioma, tipo === 'imagen' ? 'tipoImagen' : 'tipoDocumento') });
  if (bytes !== undefined && bytes > regla.maxMB * 1024 * 1024) return v(idioma, 'archivoPesado', { n: regla.maxMB });
  return null;
}

// ─── Paso 1 · Datos generales ──────────────────────────────────────
export function erroresDatosGenerales(c: CursoBorrador, idioma: Idioma = 'es'): Errores {
  const e: Errores = {};
  const titulo = c.titulo.trim();
  if (!titulo) e.titulo = v(idioma, 'tituloFalta');
  else if (titulo.length < 5) e.titulo = v(idioma, 'tituloCorto');
  else if (titulo.length > LIMITES.titulo) e.titulo = v(idioma, 'maximo', { n: LIMITES.titulo });
  const descripcion = c.descripcion.trim();
  if (!descripcion) e.descripcion = v(idioma, 'descripcionFalta');
  else if (descripcion.length < 20) e.descripcion = v(idioma, 'descripcionCorta');
  else if (descripcion.length > LIMITES.descripcion) e.descripcion = v(idioma, 'maximo', { n: LIMITES.descripcion });
  if (!CATEGORIAS.some((x) => x.id === c.categoria)) e.categoria = v(idioma, 'categoriaFalta');
  if (!NIVELES.some((x) => x.id === c.nivel)) e.nivel = v(idioma, 'nivelFalta');
  const horas = revisarEntero(c.horas, LIMITES.horas, 'nombreHoras', idioma);
  if (horas) e.horas = horas;
  if (c.imagen && revisarArchivo('imagen', c.imagen)) e.imagen = revisarArchivo('imagen', c.imagen, undefined, idioma)!;
  return e;
}

// ─── Paso 2 · Contenido ────────────────────────────────────────────
export function erroresClase(clase: ClaseBorrador, ruta: string, idioma: Idioma = 'es'): Errores {
  const e: Errores = {};
  const titulo = clase.titulo.trim();
  if (!titulo) e[`${ruta}.titulo`] = v(idioma, 'claseTituloFalta');
  else if (titulo.length > LIMITES.tituloClase) e[`${ruta}.titulo`] = v(idioma, 'maximo', { n: LIMITES.tituloClase });
  const duracion = revisarEntero(clase.duracionMin, LIMITES.duracion, 'nombreDuracion', idioma);
  if (duracion) e[`${ruta}.duracionMin`] = duracion;
  const enlace = clase.video?.trim() ?? '';
  if (enlace && (enlace.length > LIMITES.enlace || !extraerIdYoutube(enlace))) {
    e[`${ruta}.video`] = v(idioma, 'videoInvalido');
  }
  if (clase.documento && revisarArchivo('documento', clase.documento)) e[`${ruta}.documento`] = revisarArchivo('documento', clase.documento, undefined, idioma)!;
  return e;
}

export function erroresContenido(c: CursoBorrador, idioma: Idioma = 'es'): Errores {
  const e: Errores = {};
  if (c.modulos.length === 0) e.modulos = v(idioma, 'modulosFalta');
  if (c.modulos.length > LIMITES.modulos) e.modulos = v(idioma, 'modulosMax', { n: LIMITES.modulos });
  const totalClases = c.modulos.reduce((s, m) => s + m.clases.length, 0);
  if (totalClases > LIMITES.clasesCurso) e.modulos = v(idioma, 'clasesCursoMax', { n: LIMITES.clasesCurso, total: totalClases });
  else if (c.modulos.length > 0 && totalClases < LIMITES.clasesMinimo) e.modulos = v(idioma, 'clasesMinimo', { n: LIMITES.clasesMinimo, total: totalClases });
  c.modulos.forEach((m, i) => {
    const titulo = m.titulo.trim();
    if (!titulo) e[`modulos.${i}.titulo`] = v(idioma, 'moduloTituloFalta');
    else if (titulo.length > LIMITES.tituloModulo) e[`modulos.${i}.titulo`] = v(idioma, 'maximo', { n: LIMITES.tituloModulo });
    if (m.clases.length === 0) e[`modulos.${i}.clases`] = v(idioma, 'moduloClasesFalta');
    if (m.clases.length > LIMITES.clases) e[`modulos.${i}.clases`] = v(idioma, 'moduloClasesMax', { n: LIMITES.clases });
    m.clases.forEach((clase, j) => Object.assign(e, erroresClase(clase, `modulos.${i}.clases.${j}`, idioma)));
  });
  return e;
}

/**
 * Aviso (no bloquea): las horas del curso no cuadran con lo que duran sus clases. En el catálogo las horas
 * son las del video (entre 0,6 y 1,5 veces la suma de las clases), así que avisamos fuera de la mitad al
 * doble, y siempre que la diferencia pase de 1 hora. null = cuadran o aún faltan datos.
 */
export function horasSinCuadrar(c: CursoBorrador): { minutos: number; horasClases: number; horas: number } | null {
  if (!/^\d+$/.test(c.horas)) return null;
  const horas = Number(c.horas);
  const clases = c.modulos.flatMap((m) => m.clases);
  if (horas < 1 || clases.length === 0 || clases.some((x) => !/^\d+$/.test(x.duracionMin))) return null;
  const minutos = clases.reduce((s, x) => s + Number(x.duracionMin), 0);
  const razon = minutos / 60 / horas;
  if ((razon >= 0.5 && razon <= 2) || Math.abs(minutos / 60 - horas) <= 1) return null;
  return { minutos, horasClases: Math.max(1, Math.round(minutos / 60)), horas };
}

/** Clases sin un enlace de YouTube válido (se exige para publicar; los subtítulos los da YouTube). */
export function clasesSinMedia(c: CursoBorrador): number {
  return c.modulos.flatMap((m) => m.clases).filter((x) => !extraerIdYoutube(x.video)).length;
}

/** Act. 23: la primera clase sin un enlace de YouTube válido. */
export function primeraClaseSinMedia(c: CursoBorrador): { i: number; j: number; tipo: 'video'; codigo: string } | null {
  for (const [i, m] of c.modulos.entries()) {
    for (const [j, x] of m.clases.entries()) {
      if (!extraerIdYoutube(x.video)) return { i, j, tipo: 'video', codigo: `${i + 1}.${j + 1}` };
    }
  }
  return null;
}

// ─── Paso 3 · Evaluación ───────────────────────────────────────────
/** Clave para comparar enunciados: sin tildes, mayúsculas, signos ni espacios de más
    («¿Qué es Canva?» = «que es canva»). Un intento nunca muestra dos preguntas con la misma clave. */
export function claveEnunciado(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[¿?¡!.,;:"'«»“”()]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** `otras`: enunciados de las demás preguntas de la misma evaluación (no se puede repetir uno). */
export function erroresPregunta(p: PreguntaBorrador, ruta: string, idioma: Idioma = 'es', otras: string[] = []): Errores {
  const e: Errores = {};
  const enunciado = p.enunciado.trim();
  if (!enunciado) e[`${ruta}.enunciado`] = v(idioma, 'enunciadoFalta');
  else if (enunciado.length > LIMITES.enunciado) e[`${ruta}.enunciado`] = v(idioma, 'maximo', { n: LIMITES.enunciado });
  else if (otras.some((o) => claveEnunciado(o) === claveEnunciado(enunciado))) e[`${ruta}.enunciado`] = v(idioma, 'enunciadoRepetido');
  p.opciones.forEach((o, k) => {
    if (!o.trim()) e[`${ruta}.opciones.${k}`] = v(idioma, 'opcionFalta', { letra: 'ABCD'[k] });
    else if (o.trim().length > LIMITES.opcion) e[`${ruta}.opciones.${k}`] = v(idioma, 'maximo', { n: LIMITES.opcion });
  });
  const textos = p.opciones.map((o) => o.trim().toLowerCase()).filter(Boolean);
  if (new Set(textos).size !== textos.length) e[`${ruta}.opciones`] = v(idioma, 'opcionesIguales');
  if (p.correcta === null || p.correcta < 0 || p.correcta > 3) e[`${ruta}.correcta`] = v(idioma, 'correctaFalta');
  return e;
}

export function preguntaCompleta(p: PreguntaBorrador): boolean {
  return Object.keys(erroresPregunta(p, 'p')).length === 0;
}

export function erroresEvaluacion(c: CursoBorrador, idioma: Idioma = 'es'): Errores {
  const e: Errores = {};
  const ev = c.evaluacion;
  const nota = revisarEntero(ev.notaMinima, LIMITES.nota, 'nombreNota', idioma);
  if (nota) e['evaluacion.notaMinima'] = nota;
  const intentos = revisarEntero(ev.intentos, LIMITES.intentos, 'nombreIntentos', idioma);
  if (intentos) e['evaluacion.intentos'] = intentos;
  const tiempo = revisarEntero(ev.tiempoMin, LIMITES.tiempo, 'nombreTiempo', idioma);
  if (tiempo) e['evaluacion.tiempoMin'] = tiempo;
  if (ev.preguntas.length === 0) e['evaluacion.preguntas'] = v(idioma, 'preguntasFalta');
  if (ev.preguntas.length > LIMITES.preguntas) e['evaluacion.preguntas'] = v(idioma, 'preguntasMax', { n: LIMITES.preguntas });
  // Un enunciado repetido se marca en la segunda pregunta que lo usa.
  ev.preguntas.forEach((p, i) =>
    Object.assign(e, erroresPregunta(p, `evaluacion.preguntas.${i}`, idioma, ev.preguntas.slice(0, i).map((q) => q.enunciado))),
  );
  return e;
}

// ─── Paso 4 · Revisar y publicar ───────────────────────────────────
export function erroresPublicacion(c: CursoBorrador, hoy: string, instructores: readonly string[], idioma: Idioma = 'es'): Errores {
  const e: Errores = {};
  const instructor = c.instructor.trim();
  if (!instructor) e.instructor = v(idioma, 'instructorFalta');
  else if (!instructores.includes(instructor)) e.instructor = v(idioma, 'instructorLista');
  const requisitos = c.requisitos.trim();
  if (!requisitos) e.requisitos = v(idioma, 'requisitosFalta', { ninguno: t(idioma, 'admin.crear.requisitoBasico') });
  else if (requisitos.length > LIMITES.requisitos) e.requisitos = v(idioma, 'maximo', { n: LIMITES.requisitos });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(c.fechaPublicacion)) e.fechaPublicacion = v(idioma, 'fechaFalta');
  else if (c.fechaPublicacion < hoy) e.fechaPublicacion = v(idioma, 'fechaPasada');
  const sinMedia = clasesSinMedia(c);
  if (sinMedia > 0) {
    // Act. 23: qué pasó, por qué importa y qué hacer (antes: "… Todos los videos deben tener subtítulos.").
    const clave = sinMedia === 1 ? 'admin.crear.mediaPublicarUno' : 'admin.crear.mediaPublicarVarias';
    e.media = t(idioma, clave, { n: sinMedia, codigo: primeraClaseSinMedia(c)?.codigo ?? '' });
  }
  return e;
}

export function todosLosErrores(c: CursoBorrador, hoy: string, instructores: readonly string[], idioma: Idioma = 'es'): Errores {
  return {
    ...erroresDatosGenerales(c, idioma),
    ...erroresContenido(c, idioma),
    ...erroresEvaluacion(c, idioma),
    ...erroresPublicacion(c, hoy, instructores, idioma),
  };
}

/** Fecha AAAA-MM-DD de hoy en Perú. */
export function hoyEnLima(fecha = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(fecha);
}
