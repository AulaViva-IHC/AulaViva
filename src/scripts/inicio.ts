// Inicio del estudiante: carga los datos en dos partes para tener los 5 estados reales.
//   ideal    → todo cargó
//   vacío    → estudiante sin cursos: "Explorar cursos"
//   cargando → skeleton en cada tarjeta
//   error    → no cargó lo principal: qué pasó + "Reintentar"
//   parcial  → lo principal cargó pero "Esta semana" (lo pendiente, de la base) no: "No se pudo cargar esta parte" + "Reconectar"
import { ponerEstado, estaOcupado, textoAbriendoSegunDestino } from './boton';
import { iniciarProgreso, procesar, retroalimentar } from './multimodal';
import {
  $,
  $$,
  anunciar,
  completarCarga,
  enfocar,
  ESPERA_EXITO_MS,
  esperar,
  pedirJSON,
  plantilla,
  ponerMiniatura,
  simulacion,
} from './util';
import { tx } from './textos';

interface ResumenInicio {
  continuar: {
    titulo: string;
    tituloLang: string;
    clase: { id: number; etiqueta: string; titulo: string };
    /** A dónde lleva el botón: la siguiente clase o, si toca, la evaluación del módulo. */
    accion: { texto: string; href: string; tipo: string; paso?: string };
    /** Color de la categoría (var(--cat-…)), icono y miniatura de YouTube de la portada mini. */
    portada: { color: string; icono: string; miniatura: string | null; categoria: string };
    ruta: { nombre: string; estado: 'completado' | 'en-curso' | 'pendiente' | 'bloqueada' }[];
  } | null;
  certificado: {
    cursoId: number;
    curso: string;
    cursoLang: string;
    porcentaje: number;
    completadas: number;
    total: number;
    evaluacion: boolean;
    faltaEvaluacion: boolean;
  } | null;
  otros: { titulo: string; tituloLang: string; slug: string; porcentaje: number; faltaEvaluacion: boolean }[];
}
interface Pendiente {
  tipo: 'evaluacion' | 'clase';
  etiqueta: string;
  titulo: string;
  tituloLang: string;
  curso: string;
  cursoLang: string;
  href: string;
}

const simular = simulacion();
const raiz = $<HTMLElement>('[data-inicio]');
const contenido = $<HTMLElement>('[data-region="contenido"]', raiz);
const vacio = $<HTMLElement>('[data-region="vacio"]', raiz);
const error = $<HTMLElement>('[data-region="error"]', raiz);
const reintentar = $<HTMLButtonElement>('[data-accion="reintentar"]', error);
const anuncio = $<HTMLElement>('[data-anuncio-inicio]');

const semana = $<HTMLElement>('[data-semana]');
const semanaCargando = $<HTMLElement>('[data-semana-cargando]', semana);
const semanaLista = $<HTMLUListElement>('[data-semana-lista]', semana);
const semanaVacia = $<HTMLElement>('[data-semana-vacia]', semana);
const semanaError = $<HTMLElement>('[data-semana-error]', semana);
const reconectar = $<HTMLButtonElement>('[data-accion="reconectar"]', semanaError);

/** El parámetro ?simular se pasa a la API solo en desarrollo (lo usa /estados). */
const sufijo = simular ? `?simular=${simular}` : '';

const crear = <K extends keyof HTMLElementTagNameMap>(etiqueta: K, clase?: string, texto?: string) => {
  const el = document.createElement(etiqueta);
  if (clase) el.className = clase;
  if (texto !== undefined) el.textContent = texto;
  return el;
};

// ─── Mostrar regiones ──────────────────────────────────────────────
function mostrarRegion(region: 'contenido' | 'vacio' | 'error'): void {
  contenido.hidden = region !== 'contenido';
  vacio.hidden = region !== 'vacio';
  error.hidden = region !== 'error';
}

function esqueletos(cargando: boolean): void {
  for (const el of $$<HTMLElement>('[data-esqueleto]', contenido)) el.hidden = !cargando;
  if (cargando) for (const el of $$<HTMLElement>('[data-contenido]', contenido)) el.hidden = true;
}

// ─── Pintar lo principal ───────────────────────────────────────────
const textoEstado = (estado: string) => tx(`inicio.estado.${estado}`);
/** Contenido de la base: lleva su lang (el título del curso puede venir traducido; las clases están en español). */
const conLang = (el: HTMLElement, lang: string) => {
  if (lang !== document.documentElement.lang) el.lang = lang;
  return el;
};

function pintarContinuar(datos: NonNullable<ResumenInicio['continuar']>): void {
  const curso = $<HTMLElement>('[data-curso]');
  curso.textContent = datos.titulo;
  curso.removeAttribute('lang');
  conLang(curso, datos.tituloLang);
  // Portada mini: miniatura del primer video; si falla o no hay red, el color de la categoría con su icono.
  const portada = plantilla('portada-continuar');
  const caja = $<HTMLElement>('[data-portada]', portada);
  caja.style.setProperty('--portada', datos.portada.color);
  $<HTMLElement>('[data-portada-icono]', portada).append(plantilla(`icono-${datos.portada.icono}`));
  ponerMiniatura(caja, datos.portada.miniatura, datos.titulo, datos.tituloLang);
  $<HTMLElement>('[data-continuar-portada]').replaceChildren(portada);
  // Nunca solo color: la categoría también se nombra
  $<HTMLElement>('[data-categoria-nombre]').textContent = `${tx('catalogo.categoria')}: ${tx(`catalogo.categorias.${datos.portada.categoria}`)}`;
  // "Clase 4.4: " (interfaz) + el título de la clase (contenido en español)
  // Si lo que sigue es una evaluación, lo mismo que el botón: "Siguiente: Evaluación del módulo 1".
  if (datos.accion.paso) $<HTMLElement>('[data-clase]').replaceChildren(tx('misCursos.siguienteEvaluacion', { evaluacion: datos.accion.paso }));
  else $<HTMLElement>('[data-clase]').replaceChildren(`${datos.clase.etiqueta}: `, conLang(crear('span', '', datos.clase.titulo), 'es'));
  // A dónde lleva el botón: la siguiente clase o, si toca, la evaluación del módulo (nunca una clase bloqueada).
  const continuar = $<HTMLAnchorElement>('[data-continuar]');
  continuar.href = datos.accion.href;
  textoAbriendoSegunDestino(continuar, tx('inicio.abriendoClase'), tx('comun.abriendoEvaluacion'), tx('comun.abriendo'));
  if (datos.accion.tipo !== 'clase') $<HTMLElement>('[data-continuar-texto]', continuar).textContent = datos.accion.texto;

  const ruta = $<HTMLOListElement>('[data-ruta]');
  ruta.replaceChildren(
    ...datos.ruta.map((paso, i) => {
      const li = crear('li', 'paso');
      li.dataset.estado = paso.estado;
      if (i > 0 && datos.ruta[i - 1].estado === 'completado') li.dataset.linea = 'hecha';
      if (paso.estado === 'en-curso') li.setAttribute('aria-current', 'step');
      const circulo = crear('span', 'paso__circulo');
      circulo.setAttribute('aria-hidden', 'true');
      if (paso.estado === 'completado') circulo.append(plantilla('paso-completado'));
      if (paso.estado === 'bloqueada') circulo.append(plantilla('paso-bloqueada'));
      if (paso.estado === 'pendiente') circulo.textContent = String(i + 1);
      const textos = crear('span', 'paso__textos');
      textos.append(crear('span', 'paso__nombre', paso.nombre), crear('span', 'paso__estado', textoEstado(paso.estado)));
      li.append(circulo, textos);
      return li;
    }),
  );
}

function pintarCertificado(datos: ResumenInicio['certificado']): void {
  const bloque = $<HTMLElement>('.certificado [data-contenido]');
  const sin = $<HTMLElement>('[data-cert-vacio]');
  if (!datos) {
    bloque.hidden = true;
    sin.hidden = false;
    return;
  }
  sin.hidden = true;
  bloque.hidden = false;
  $<HTMLElement>('[data-porcentaje]').textContent = `${datos.porcentaje} %`;
  // Dentro del anillo solo "100 %" y "23 de 23 clases" (no cabe más). Con 100 % de clases sin aprobar, "Falta la
  // evaluación" va debajo del anillo, como texto aparte, para que el anillo no parezca terminado.
  $<HTMLElement>('[data-clases]').textContent = tx('inicio.clasesDe', { completadas: datos.completadas, total: datos.total });
  $<HTMLElement>('[data-cert-falta]').hidden = !datos.faltaEvaluacion;
  const certCurso = $<HTMLElement>('[data-cert-curso]');
  certCurso.textContent = datos.curso;
  certCurso.removeAttribute('lang');
  conLang(certCurso, datos.cursoLang);
  // Ya vio todas las clases: el paso que falta para el certificado es la evaluación final.
  const rendir = $<HTMLElement>('[data-cert-rendir]');
  rendir.hidden = !datos.evaluacion;
  $<HTMLAnchorElement>('a', rendir).href = `/evaluacion/${datos.cursoId}`;
  $<HTMLElement>('[data-anillo]').setAttribute(
    'aria-label',
    tx('inicio.anilloEtiqueta', { porcentaje: datos.porcentaje, completadas: datos.completadas, total: datos.total, curso: datos.curso }) +
      (datos.faltaEvaluacion ? `. ${tx('inicio.faltaEvaluacion')}` : ''),
  );
  const avance = $<SVGCircleElement>('[data-anillo-avance]');
  const total = Number(avance.dataset.circunferencia);
  // Se anima en el siguiente cuadro, cuando el anillo ya es visible.
  requestAnimationFrame(() =>
    requestAnimationFrame(() => avance.setAttribute('stroke-dashoffset', String(total * (1 - datos.porcentaje / 100)))),
  );
}

function pintarOtros(otros: ResumenInicio['otros']): void {
  const lista = $<HTMLUListElement>('[data-otros]');
  const sin = $<HTMLElement>('[data-otros-vacio]');
  lista.hidden = otros.length === 0;
  sin.hidden = otros.length > 0;
  lista.replaceChildren(
    ...otros.map((curso) => {
      const li = crear('li', 'otro');
      const fila = crear('div', 'otro__fila');
      // Título y, debajo, "Falta la evaluación" en texto pequeño (si vio todas las clases sin aprobar); a la derecha
      // solo el porcentaje. Así nada empuja la tarjeta hacia afuera.
      const textos = crear('div', 'otro__textos');
      textos.append(conLang(crear('span', 'otro__titulo', curso.titulo), curso.tituloLang));
      if (curso.faltaEvaluacion) textos.append(crear('span', 'otro__nota', tx('inicio.faltaEvaluacion')));
      fila.append(textos, crear('span', 'otro__porcentaje', `${curso.porcentaje} %`));
      const barra = crear('div', 'barra');
      barra.setAttribute('aria-hidden', 'true');
      const avance = crear('div', 'barra__avance');
      avance.style.width = '0%';
      barra.append(avance);
      requestAnimationFrame(() => requestAnimationFrame(() => (avance.style.width = `${curso.porcentaje}%`)));
      li.append(fila, barra);
      return li;
    }),
  );
}

// ─── Cargar lo principal ───────────────────────────────────────────
// Con reintento: el aviso de error sigue a la vista con "Reintentando…" hasta saber el
// resultado; así el botón muestra el éxito (verde + earcon + vibración) o el error.
async function cargarInicio(reintento = false): Promise<'ok' | 'vacio' | 'error'> {
  raiz.setAttribute('aria-busy', 'true');
  if (!reintento) {
    mostrarRegion('contenido');
    esqueletos(true);
  }
  // Firma de Progreso (Act. 14): carga automática → gotas solo si tarda más de 1 s, sin campanita al final
  // (el reintento ya tiene las gotas de su botón).
  const progreso = reintento ? null : iniciarProgreso(raiz, { automatico: true, texto: tx('inicio.cargando') });
  if (simular === 'cargando') return new Promise(() => {}); // se queda cargando (solo /estados)

  const inicio = performance.now();
  try {
    const { respuesta, datos } = await pedirJSON<ResumenInicio>(`/api/inicio${sufijo}`);
    if (respuesta.status === 401) {
      window.location.assign('/login?volver=/inicio');
      return 'error';
    }
    if (!respuesta.ok) throw new Error('servidor');
    await completarCarga(inicio);
    if (reintento) {
      retroalimentar(reintentar, 'exito', tx('inicio.cargado'));
      await esperar(ESPERA_EXITO_MS); // se alcanza a ver el check verde
      mostrarRegion('contenido');
      ponerEstado(reintentar, 'normal');
    }

    if (!datos.continuar && datos.otros.length === 0) {
      mostrarRegion('vacio');
      // El estado vacío ya dice «Aún no tienes cursos…» en pantalla: el anuncio no lo repite (se oía dos veces).
      anunciar(anuncio, tx('inicio.listo'));
      return 'vacio';
    }
    esqueletos(false);
    if (datos.continuar) {
      pintarContinuar(datos.continuar);
      $<HTMLElement>('.continuar [data-contenido]').hidden = false;
    }
    pintarCertificado(datos.certificado);
    pintarOtros(datos.otros);
    anunciar(anuncio, tx('inicio.listo'));
    return 'ok';
  } catch {
    await completarCarga(inicio);
    mostrarRegion('error');
    if (reintento) retroalimentar(reintentar, 'error', tx('inicio.errorSigue'));
    else anunciar(anuncio, tx('inicio.errorAnuncio'));
    return 'error';
  } finally {
    progreso?.detener(); // el resultado ya se anuncia arriba
    raiz.setAttribute('aria-busy', 'false');
  }
}

// ─── "Esta semana" (independiente: si falla, estado parcial) ────────
function filaPendiente(p: Pendiente): HTMLLIElement {
  const li = crear('li', 'tarea');
  const textos = crear('span', 'tarea__textos');
  const enlace = crear('a', 'tarea__titulo', p.titulo);
  enlace.href = p.href;
  textos.append(conLang(enlace, p.tituloLang), conLang(crear('span', 'tarea__curso', p.curso), p.cursoLang));
  const badge = plantilla(`pendiente-${p.tipo}`);
  badge.querySelector('[data-badge-texto]')!.textContent = p.etiqueta;
  li.append(textos, badge);
  return li;
}

async function cargarSemana(reintento = false): Promise<boolean> {
  semana.setAttribute('aria-busy', 'true');
  if (!reintento) {
    semanaError.hidden = true;
    semanaLista.hidden = true;
    semanaVacia.hidden = true;
    semanaCargando.hidden = false;
  }
  if (simular === 'cargando') return new Promise(() => {});

  const inicio = performance.now();
  try {
    const { respuesta, datos } = await pedirJSON<{ pendientes: Pendiente[] }>(`/api/esta-semana${sufijo}`);
    if (!respuesta.ok) throw new Error('servidor');
    await completarCarga(inicio);
    if (reintento) {
      retroalimentar(reconectar, 'exito', tx('inicio.semanaCargada'));
      await esperar(ESPERA_EXITO_MS);
      semanaError.hidden = true;
      ponerEstado(reconectar, 'normal');
    }
    semanaLista.replaceChildren(...datos.pendientes.slice(0, 4).map(filaPendiente));
    semanaLista.hidden = datos.pendientes.length === 0;
    semanaVacia.hidden = datos.pendientes.length > 0;
    return true;
  } catch {
    await completarCarga(inicio);
    semanaError.hidden = false;
    if (reintento) retroalimentar(reconectar, 'error', tx('inicio.semanaSigue'));
    return false;
  } finally {
    semanaCargando.hidden = true;
    semana.setAttribute('aria-busy', 'false');
  }
}

// ─── Botones de recuperación ───────────────────────────────────────
// Botones multimodales (§5.8): éxito o error según el resultado.
reintentar.addEventListener('click', async () => {
  if (estaOcupado(reintentar)) return;
  procesar(reintentar);
  const resultado = await cargarInicio(true);
  if (resultado === 'error') return; // el botón sigue a la vista y con el foco
  enfocar($<HTMLElement>('[data-titulo-pagina]')); // el botón desapareció: el foco no se pierde
  if (resultado === 'ok') void cargarSemana();
});

reconectar.addEventListener('click', async () => {
  if (estaOcupado(reconectar)) return;
  procesar(reconectar);
  if (await cargarSemana(true)) enfocar($<HTMLElement>('#semana-titulo'));
});

// ─── Arranque: las dos partes se piden a la vez ────────────────────
void cargarInicio();
void cargarSemana();
