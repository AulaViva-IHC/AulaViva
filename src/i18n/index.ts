// Internacionalización: español, quechua chanka (Act. 17) e inglés.
// Lo usan el servidor (componentes .astro y APIs, con Astro.locals) y el navegador (src/scripts/*).
// Aquí está la interfaz; el título, el resumen y la descripción de los cursos vienen de la base
// (titulo_qu / titulo_en…, campos qu y en del curso).
//
//   t('en', 'catalogo.clases', { n: 12 })  →  "12 classes"
//   Si una clave falta en el idioma pedido se usa el español; si falta en los dos, la propia clave.
//
// Dos idiomas por página (Astro.locals):
//   idioma   → el elegido en el menú (cookie "idioma"). Lo usan la cabecera y el pie públicos, el aviso de
//              conexión, los menús y los datos de los cursos (título/resumen/descripción en quechua o inglés).
//   idiomaUI → el de la interfaz de la pantalla: el elegido en toda la aplicación (español, quechua chanka
//              o inglés), salvo RUTAS_SOLO_ESPANOL (/estados), que quedan en español en los tres idiomas.
//              Los títulos de las clases de YouTube y las preguntas son contenido en español: van con lang="es".
//
// Formatos regionales (zona America/Lima, con Intl):
//   fecha  → es/qu DD/MM/AAAA · en MM/DD/YYYY (en-US)
//   hora   → es 12 h ("6:00 p. m.") · qu 24 h ("18:00") · en 12 h ("6:00 PM")
//   moneda → es/qu "S/ 49.90" (es-PE) · en "PEN 49.90" (en-US); 0 = "Gratis" / "Yanqalla" / "Free"
//
// Prueba de estrés (l10n, solo desarrollo, ?i18n=estres): cada texto traducido crece un 35 %
// con relleno visible entre corchetes, para encontrar desbordes.
//
// Peso en el navegador: el servidor tiene los tres diccionarios; el navegador trae siempre el español (es la
// reserva de cualquier clave) y descarga el quechua o el inglés solo si la página está en ese idioma (ver abajo).
import es from './es.json';
import qu from './qu.json';
import en from './en.json';

export type Idioma = 'es' | 'qu' | 'en';
export const IDIOMAS: readonly Idioma[] = ['es', 'qu', 'en'];
export const IDIOMA_POR_DEFECTO: Idioma = 'es';
/** Cookie que recuerda el idioma (1 año) para que el servidor pinte la página ya traducida. */
export const COOKIE_IDIOMA = 'idioma';
export const ZONA = 'America/Lima';
/** Locale de Intl de cada idioma. */
export const LOCALE: Record<Idioma, string> = { es: 'es-PE', qu: 'es-PE', en: 'en-US' };

/** Pantallas que quedan solo en español en cualquier idioma (desarrollo y actividades del curso). */
export const RUTAS_SOLO_ESPANOL = ['/estados'];

type Diccionario = { [clave: string]: string | Diccionario };
// En el servidor, los tres. En el navegador, import.meta.env.SSR es false al construir: el quechua y el inglés
// quedan fuera del paquete y se cargan aparte, solo el que use la página (<html data-idioma> y data-idioma-ui).
// El await de nivel superior hace que ningún script use t() antes de tener su diccionario.
const DICCIONARIOS: Partial<Record<Idioma, Diccionario>> = import.meta.env.SSR ? { es, qu, en } : { es };
if (!import.meta.env.SSR && typeof document !== 'undefined') {
  const raiz = document.documentElement.dataset;
  const pedidos = new Set([raiz.idioma, raiz.idiomaUi].filter((i): i is 'qu' | 'en' => i === 'qu' || i === 'en'));
  await Promise.all([...pedidos].map((i) => cargarDiccionario(i)));
}

/** Navegador: trae el diccionario de un idioma si aún no está (p. ej. para confirmar «Idioma: English» al elegirlo). */
export async function cargarDiccionario(idioma: Idioma): Promise<void> {
  if (DICCIONARIOS[idioma]) return;
  try {
    DICCIONARIOS[idioma] = (idioma === 'qu' ? await import('./qu.json') : await import('./en.json')).default as Diccionario;
  } catch {
    // Sin red y sin caché: t() cae al español, como con cualquier clave que falte.
  }
}

export type Variables = Record<string, string | number>;

export function esIdioma(valor: unknown): valor is Idioma {
  return valor === 'es' || valor === 'qu' || valor === 'en';
}

/** ¿La ruta queda solo en español (desarrollo y actividades del curso)? */
export function soloEspanol(ruta: string): boolean {
  const limpia = ruta.length > 1 ? ruta.replace(/\/+$/, '') : ruta;
  return RUTAS_SOLO_ESPANOL.includes(limpia);
}

/** Idioma de la interfaz de una ruta: el elegido, salvo en las rutas solo en español. */
export function idiomaDeInterfaz(idioma: Idioma, ruta: string): Idioma {
  return soloEspanol(ruta) ? 'es' : idioma;
}

function buscar(dic: Diccionario, clave: string): string | undefined {
  let nodo: string | Diccionario | undefined = dic;
  for (const parte of clave.split('.')) {
    if (typeof nodo !== 'object' || nodo === null) return undefined;
    nodo = nodo[parte];
  }
  return typeof nodo === 'string' ? nodo : undefined;
}

// ─── Plurales (Intl.PluralRules) ────────────────────────────────────
// En los diccionarios: "{n, plural, one {# hora} other {# horas}}" (# = el número). También "=0 {…}" exacto.
// Las ramas no llevan otras variables dentro: van fuera ("{n, plural, one {# clase} other {# clases}} de {curso}").
// El quechua no marca el plural después de un número ("3 yachachikuy"): sus textos pueden usar solo "other".
const REGLAS_PLURAL = new Map<Idioma, Intl.PluralRules>();
function reglaPlural(idioma: Idioma): Intl.PluralRules {
  let regla = REGLAS_PLURAL.get(idioma);
  if (!regla) {
    // Si el entorno no trae reglas para quechua, Intl usa las del idioma por defecto: el texto qu solo usa "other".
    regla = new Intl.PluralRules(idioma);
    REGLAS_PLURAL.set(idioma, regla);
  }
  return regla;
}
const PATRON_PLURAL = /\{(\w+),\s*plural,((?:\s*(?:=\d+|zero|one|two|few|many|other)\s*\{[^{}]*\})+)\s*\}/g;
const PATRON_CASO = /(=\d+|zero|one|two|few|many|other)\s*\{([^{}]*)\}/g;

/** Reemplaza {n}, {nombre}… por sus valores y elige la forma de {n, plural, …} según el idioma. */
export function interpolar(texto: string, variables?: Variables, idioma: Idioma = 'es'): string {
  if (!variables) return texto;
  const conPlurales = texto.replace(PATRON_PLURAL, (todo, nombre: string, casos: string) => {
    if (!(nombre in variables)) return todo;
    const valor = Number(variables[nombre]);
    const formas = new Map([...casos.matchAll(PATRON_CASO)].map((m) => [m[1]!, m[2]!]));
    const forma = formas.get(`=${valor}`) ?? formas.get(reglaPlural(idioma).select(valor)) ?? formas.get('other') ?? '';
    return forma.replace(/#/g, String(variables[nombre]));
  });
  return conPlurales.replace(/\{(\w+)\}/g, (todo, nombre: string) =>
    nombre in variables ? String(variables[nombre]) : todo,
  );
}

/** Texto traducido de `clave` ("catalogo.niveles.basico") con interpolación de {n} y plurales. */
export function t(idioma: Idioma, clave: string, variables?: Variables): string {
  const dic = DICCIONARIOS[idioma];
  const texto = (dic && buscar(dic, clave)) ?? buscar(es, clave) ?? clave;
  return interpolar(texto, variables, idioma);
}

/** Todas las claves (hojas) de una rama del diccionario español, con su ruta completa. */
export function clavesDe(rama: string): string[] {
  const nodo = rama.split('.').reduce<Diccionario | string | undefined>(
    (n, parte) => (typeof n === 'object' && n !== null ? n[parte] : undefined),
    es,
  );
  const salida: string[] = [];
  const recorrer = (n: Diccionario | string | undefined, ruta: string) => {
    if (typeof n === 'string') salida.push(ruta);
    else if (n) for (const [k, v] of Object.entries(n)) recorrer(v, `${ruta}.${k}`);
  };
  recorrer(nodo, rama);
  return salida;
}

/**
 * Alarga un texto un 35 % (redondeado hacia arriba) con relleno visible:
 * "Cursos" → "Cursos [Cur]". El relleno repite las letras del propio texto.
 */
export function estresar(texto: string): string {
  const letras = texto.replace(/[^\p{L}]/gu, '') || 'x';
  const extra = Math.max(3, Math.ceil(texto.length * 0.35));
  // " [" y "]" cuentan como parte del 35 %.
  const relleno = Math.max(1, extra - 3);
  let r = '';
  for (let i = 0; r.length < relleno; i++) r += letras[i % letras.length];
  return `${texto} [${r}]`;
}

/** Función t ligada a un idioma (y al modo estrés): la usan los componentes del servidor. */
export function traductor(idioma: Idioma, estres = false) {
  return (clave: string, variables?: Variables): string => {
    const texto = t(idioma, clave, variables);
    return estres ? estresar(texto) : texto;
  };
}

/**
 * Textos de una o varias ramas como objeto plano { "clase.marcar": "…" } para el JavaScript del navegador
 * (TextosCliente.astro los pinta en <script type="application/json" id="textos-pagina">; scripts/textos.ts los lee).
 */
export function textosPlanos(idioma: Idioma, estres: boolean, ramas: string[]): Record<string, string> {
  const tr = traductor(idioma, estres);
  const salida: Record<string, string> = {};
  for (const rama of ramas) for (const clave of clavesDe(rama)) salida[clave] = tr(clave);
  return salida;
}

// ─── Formatos regionales ────────────────────────────────────────────

const FECHA: Record<Idioma, Intl.DateTimeFormat> = {
  es: new Intl.DateTimeFormat('es-PE', { timeZone: ZONA, day: '2-digit', month: '2-digit', year: 'numeric' }),
  qu: new Intl.DateTimeFormat('es-PE', { timeZone: ZONA, day: '2-digit', month: '2-digit', year: 'numeric' }),
  en: new Intl.DateTimeFormat('en-US', { timeZone: ZONA, month: '2-digit', day: '2-digit', year: 'numeric' }),
};
const HORA: Record<Idioma, Intl.DateTimeFormat> = {
  es: new Intl.DateTimeFormat('es-PE', { timeZone: ZONA, hour: 'numeric', minute: '2-digit', hour12: true }),
  qu: new Intl.DateTimeFormat('es-PE', { timeZone: ZONA, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }),
  en: new Intl.DateTimeFormat('en-US', { timeZone: ZONA, hour: 'numeric', minute: '2-digit', hour12: true }),
};
const MONEDA: Record<Idioma, Intl.NumberFormat> = {
  es: new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' }),
  qu: new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' }),
  en: new Intl.NumberFormat('en-US', { style: 'currency', currency: 'PEN' }),
};
const DIA_CORTO: Record<Idioma, Intl.DateTimeFormat> = {
  es: new Intl.DateTimeFormat('es-PE', { timeZone: ZONA, weekday: 'short', day: 'numeric' }),
  qu: new Intl.DateTimeFormat('es-PE', { timeZone: ZONA, weekday: 'short', day: 'numeric' }),
  en: new Intl.DateTimeFormat('en-US', { timeZone: ZONA, weekday: 'short', day: 'numeric' }),
};

const aFecha = (valor: Date | string) => (valor instanceof Date ? valor : new Date(valor));

/** "20/11/2026" (es, qu) · "11/20/2026" (en). */
export function formatearFecha(valor: Date | string, idioma: Idioma = 'es'): string {
  return FECHA[idioma].format(aFecha(valor));
}

/** Español: "6:00 p. m." · quechua: "18:00" · inglés: "6:00 PM". */
export function formatearHora(valor: Date | string, idioma: Idioma): string {
  return HORA[idioma].format(aFecha(valor));
}

/** "20/11/2026 · 6:00 p. m." · "11/20/2026 · 6:00 PM". */
export function formatearFechaHora(valor: Date | string, idioma: Idioma): string {
  return `${formatearFecha(valor, idioma)} · ${formatearHora(valor, idioma)}`;
}

/** "S/ 49.90" (es, qu) · "PEN 49.90" (en); 0 → "Gratis" / "Yanqalla" / "Free". */
export function formatearPrecio(soles: number, idioma: Idioma): string {
  return soles === 0 ? t(idioma, 'catalogo.gratis') : MONEDA[idioma].format(soles);
}

/** "mié 3" · "Wed 3" (día de la semana corto + número). */
export function formatearDiaCorto(valor: Date | string, idioma: Idioma): string {
  return DIA_CORTO[idioma].format(aFecha(valor)).replace(/\.$/, '');
}

/** Número con los separadores del idioma ("1,001" en inglés). */
export function formatearNumero(n: number, idioma: Idioma): string {
  return new Intl.NumberFormat(LOCALE[idioma]).format(n);
}

/** "Hace 1 día", "Hace 3 días", "Hace 1 semana"… / "1 day ago"… (última visita, avisos). */
export function haceCuanto(fecha: Date, idioma: Idioma, ahora = new Date()): string {
  const horas = Math.max(0, (ahora.getTime() - fecha.getTime()) / 3_600_000);
  if (horas < 1) return t(idioma, 'tiempo.momento');
  if (horas < 24) return t(idioma, 'tiempo.horas', { n: Math.floor(horas) });
  const dias = Math.floor(horas / 24);
  if (dias < 7) return t(idioma, dias === 1 ? 'tiempo.dia' : 'tiempo.dias', { n: dias });
  const semanas = Math.floor(dias / 7);
  if (semanas < 5) return t(idioma, semanas === 1 ? 'tiempo.semana' : 'tiempo.semanas', { n: semanas });
  const meses = Math.floor(dias / 30);
  return meses <= 1 ? t(idioma, 'tiempo.mes') : t(idioma, 'tiempo.meses', { n: meses });
}
