// Mis cursos con los 5 estados reales (ver el comentario de src/pages/mis-cursos.astro).
// La lista (/api/mis-cursos) y el aviso del certificado (/api/certificado-listo) se piden a la vez;
// si solo falla el aviso, el resto funciona (estado parcial).
import { ponerEstado, estaOcupado, textoAbriendoSegunDestino } from './boton';
import { iniciarProgreso, procesar, retroalimentar } from './multimodal';
import { irAPestana } from './pestanas';
import { $, anunciar, completarCarga, enfocar, ESPERA_EXITO_MS, esperar, pedirJSON, plantilla, ponerMiniatura, simulacion } from './util';
import { tx } from './textos';
import { salirDelCurso } from './salir-curso';

interface MiCurso {
  slug: string;
  titulo: string;
  tituloLang?: string;
  categoria: string;
  total: number;
  completadas: number;
  porcentaje: number;
  /** Vio todas las clases pero falta aprobar una evaluación: «100 % de clases · falta la evaluación». */
  faltaEvaluacion: boolean;
  nota: number | null;
  /** Token de la categoría (var(--cat-…)): fondo de la portada y franja de avance. */
  color: string;
  icono: string;
  /** ID de YouTube del primer video (miniatura), o null. */
  miniatura: string | null;
  /** La siguiente clase sin completar (siguiente = true) o, si ya vio todas, la última que abrió. */
  clase: { id: number; codigo: string; titulo: string };
  siguiente: boolean;
  /** "Repasar la clase X.Y": la última que de verdad vio (completada o con video visto), si el botón lleva a otra. */
  repasar: { id: number; codigo: string; titulo: string } | null;
  hace: string;
  /** paso: con una evaluación por delante, su nombre ("Evaluación del módulo 1"). */
  accion: { texto: string; href: string; tipo: string; paso?: string };
}
interface Lista {
  enCurso: MiCurso[];
  completados: MiCurso[];
}

const simular = simulacion();
const sufijo = simular ? `?simular=${simular}` : '';
const raiz = $<HTMLElement>('[data-mis-cursos]');
const contenido = $<HTMLElement>('[data-region="contenido"]', raiz);
const vacio = $<HTMLElement>('[data-region="vacio"]', raiz);
const error = $<HTMLElement>('[data-region="error"]', raiz);
const reintentar = $<HTMLElement>('[data-accion="reintentar"]', error);
const anuncio = $<HTMLElement>('[data-anuncio-mis-cursos]');
const avisoCert = $<HTMLElement>('[data-aviso-cert]', raiz);
const avisoError = $<HTMLElement>('[data-aviso-cert-error]', raiz);
const reconectar = $<HTMLElement>('[data-accion="reconectar"]', avisoError);

function mostrar(region: 'contenido' | 'vacio' | 'error'): void {
  contenido.hidden = region !== 'contenido';
  vacio.hidden = region !== 'vacio';
  // "Continuar te lleva a la última clase…" solo tiene sentido si hay cursos.
  const bajada = document.querySelector<HTMLElement>('[data-bajada-con-cursos]')?.closest('p');
  if (bajada) bajada.hidden = region === 'vacio';
  error.hidden = region !== 'error';
}

function fila(c: MiCurso, completado: boolean): DocumentFragment {
  const t = plantilla('mi-curso');
  const portada = $<HTMLElement>('[data-portada]', t);
  portada.style.setProperty('--portada', c.color);
  ponerMiniatura(portada, c.miniatura, c.titulo, c.tituloLang);
  $<HTMLElement>('[data-portada-icono]', t).append(plantilla(`icono-${c.icono}`));
  $<HTMLElement>('[data-categoria]', t).textContent = c.categoria;
  $<HTMLElement>('[data-clases]', t).textContent = tx('misCursos.clases', { n: c.total });
  const titulo = $<HTMLElement>('[data-titulo]', t);
  titulo.textContent = c.titulo;
  if (c.tituloLang && c.tituloLang !== document.documentElement.lang) titulo.lang = c.tituloLang;
  // "Siguiente clase: 4.4 " (o "Última clase:" si ya vio todas) + el título de la clase (contenido en español)
  const claseTitulo = document.createElement('span');
  claseTitulo.textContent = c.clase.titulo;
  if (document.documentElement.lang !== 'es') claseTitulo.lang = 'es';
  // Si lo que sigue es una evaluación (de módulo o la final), la tarjeta lo dice igual que el botón:
  // "Siguiente: Evaluación del módulo 1" (la clase siguiente aún está bloqueada).
  if (c.accion.paso && !completado) {
    $<HTMLElement>('[data-clase]', t).replaceChildren(tx('misCursos.siguienteEvaluacion', { evaluacion: c.accion.paso }));
  } else {
    const etiquetaClase = c.siguiente && !completado ? 'misCursos.siguienteClase' : 'misCursos.ultimaClase';
    $<HTMLElement>('[data-clase]', t).replaceChildren(tx(etiquetaClase, { codigo: c.clase.codigo }), claseTitulo);
  }
  const barra = $<HTMLElement>('[data-barra]', t);
  barra.style.background = c.color;
  barra.dataset.ancho = `${c.porcentaje}%`; // se aplica cuando la lista ya se ve (animarBarras)
  $<HTMLElement>('[data-porcentaje]', t).textContent = tx(c.faltaEvaluacion ? 'misCursos.completadoFalta' : 'misCursos.completado', { n: c.porcentaje });
  $<HTMLElement>('[data-hace]', t).textContent = c.hace;

  const boton = $<HTMLAnchorElement>('[data-continuar]', t);
  boton.href = c.accion.href;
  textoAbriendoSegunDestino(boton, tx('misCursos.abriendoClase'), tx('comun.abriendoEvaluacion'), tx('comun.abriendo'));
  $<HTMLElement>('[data-continuar-texto]', t).textContent = c.accion.texto;
  $<HTMLElement>('[data-continuar-curso]', t).textContent = `: ${c.titulo}`;
  // "Repasar la clase X.Y" (secundaria): la última que de verdad vio, cuando el botón lleva a otra parte.
  const repasar = $<HTMLAnchorElement>('[data-repasar]', t);
  if (c.repasar && !completado) {
    repasar.href = `/clase/${c.repasar.id}`;
    $<HTMLElement>('[data-repasar-texto]', t).textContent = tx('misCursos.repasarClase', { codigo: c.repasar.codigo });
    $<HTMLElement>('[data-repasar-curso]', t).textContent = `: ${c.titulo}`;
    repasar.hidden = false;
  } else repasar.remove();
  // "Salir del curso" (con Deshacer): solo en los cursos sin aprobar.
  const salir = $<HTMLButtonElement>('[data-salir]', t);
  salir.dataset.slug = c.slug;
  $<HTMLElement>('[data-salir-curso]', t).textContent = `: ${c.titulo}`;
  if (completado) $<HTMLElement>('[data-salir-fila]', t).remove();
  if (completado) {
    const aprobado = plantilla('aprobado');
    $<HTMLElement>('[data-badge-texto]', aprobado).textContent = tx('misCursos.aprobadoNota', { nota: c.nota ?? '' });
    $<HTMLElement>('.mi-curso__etiquetas', t).append(aprobado);
  }
  // Todas las tarjetas con el mismo estilo (menta): ninguna es más importante que otra.
  return t;
}

/** Las barras crecen desde 0 con transición; también al abrir la otra pestaña. */
function animarBarras(): void {
  for (const barra of document.querySelectorAll<HTMLElement>('[data-mis-cursos] [data-barra]')) {
    if (!barra.offsetParent || barra.style.width) continue; // oculta (otra pestaña) o ya pintada
    void barra.offsetWidth;
    barra.style.width = barra.dataset.ancho ?? '0%';
  }
}
document.addEventListener('pestana', animarBarras);

raiz.addEventListener('click', (e) => {
  const boton = (e.target as Element).closest<HTMLButtonElement>('[data-salir]');
  if (!boton?.dataset.slug) return;
  void salirDelCurso(
    boton,
    boton.dataset.slug,
    async () => {
      await cargar();
      enfocar($<HTMLElement>('[data-titulo-pagina]'));
    },
    async () => {
      await cargar();
    },
  );
});

function contador(id: string, n: number): void {
  const c = $<HTMLElement>(`[data-pestana="${id}"] [data-contador]`);
  c.textContent = String(n);
  c.hidden = false;
}

async function cargar(reintento = false): Promise<'ok' | 'vacio' | 'error'> {
  raiz.setAttribute('aria-busy', 'true');
  // Firma de Progreso (Act. 14): carga automática → gotas solo si tarda más de 1 s, sin campanita al final.
  const progreso = reintento ? null : iniciarProgreso(raiz, { automatico: true, texto: tx('misCursos.cargando') });
  if (simular === 'cargando') return new Promise(() => {});
  const inicio = performance.now();
  try {
    const { respuesta, datos } = await pedirJSON<Lista>(`/api/mis-cursos${sufijo}`);
    if (respuesta.status === 401) {
      window.location.assign('/login?volver=/mis-cursos');
      return 'error';
    }
    if (!respuesta.ok) throw new Error('servidor');
    await completarCarga(inicio);
    if (reintento) {
      retroalimentar(reintentar, 'exito', tx('misCursos.cargados'));
      await esperar(ESPERA_EXITO_MS);
      ponerEstado(reintentar, 'normal');
    }
    if (datos.enCurso.length + datos.completados.length === 0) {
      mostrar('vacio');
      anunciar(anuncio, tx('misCursos.vacioAnuncio'));
      return 'vacio';
    }
    $<HTMLElement>('[data-lista="en-curso"]').replaceChildren(...datos.enCurso.map((c) => fila(c, false)));
    $<HTMLElement>('[data-lista="completados"]').replaceChildren(...datos.completados.map((c) => fila(c, true)));
    $<HTMLElement>('[data-vacio="en-curso"]').hidden = datos.enCurso.length > 0;
    $<HTMLElement>('[data-vacio="completados"]').hidden = datos.completados.length > 0;
    contador('en-curso', datos.enCurso.length);
    contador('completados', datos.completados.length);
    mostrar('contenido');
    animarBarras();
    // Si no queda nada en curso, se abre "Completados"; también con ?pestana=completados.
    const pedida = new URL(window.location.href).searchParams.get('pestana');
    if (pedida === 'completados' || datos.enCurso.length === 0) irAPestana('completados');
    anunciar(anuncio, tx('misCursos.resumen', { enCurso: datos.enCurso.length, completados: datos.completados.length }));
    return 'ok';
  } catch {
    await completarCarga(inicio);
    mostrar('error');
    if (reintento) retroalimentar(reintentar, 'error', tx('misCursos.errorSigue'));
    else anunciar(anuncio, tx('misCursos.errorAnuncio'));
    return 'error';
  } finally {
    progreso?.detener(); // el resultado ya se anuncia arriba
    raiz.setAttribute('aria-busy', 'false');
  }
}

async function cargarAviso(reintento = false): Promise<boolean> {
  if (simular === 'cargando') return false;
  const inicio = performance.now();
  try {
    const { respuesta, datos } = await pedirJSON<{ listo: { curso: string; cursoId: number; nota: number; codigo: string | null } | null }>(`/api/certificado-listo${sufijo}`);
    if (!respuesta.ok) throw new Error('servidor');
    await completarCarga(inicio);
    if (reintento) {
      retroalimentar(reconectar, 'exito', tx('misCursos.avisoCargado'));
      await esperar(ESPERA_EXITO_MS);
      ponerEstado(reconectar, 'normal');
    }
    avisoError.hidden = true;
    avisoCert.hidden = !datos.listo;
    if (datos.listo) {
      $<HTMLElement>('[data-aviso-cert-titulo]', avisoCert).textContent = tx('misCursos.terminaste', { curso: datos.listo.curso });
      const { codigo, cursoId, nota } = datos.listo;
      $<HTMLElement>('[data-aviso-cert-texto]', avisoCert).textContent = codigo
        ? tx('misCursos.aprobasteListo', { nota })
        : tx('misCursos.aprobasteConfirma', { nota });
      const enlace = $<HTMLAnchorElement>('[data-aviso-cert-enlace]', avisoCert);
      enlace.href = codigo ? `/certificados?codigo=${codigo}` : `/resultado/${cursoId}`;
      $<HTMLElement>('.boton__contenido', enlace).textContent = codigo ? tx('misCursos.verCertificado') : tx('misCursos.obtenerCertificado');
    }
    return true;
  } catch {
    await completarCarga(inicio);
    avisoCert.hidden = true;
    avisoError.hidden = false;
    if (reintento) retroalimentar(reconectar, 'error', tx('misCursos.avisoSigue'));
    return false;
  }
}

reintentar.addEventListener('click', async () => {
  if (estaOcupado(reintentar)) return;
  procesar(reintentar);
  const resultado = await cargar(true);
  if (resultado === 'error') return;
  enfocar($<HTMLElement>('[data-titulo-pagina]'));
  if (resultado === 'ok') void cargarAviso();
});

reconectar.addEventListener('click', async () => {
  if (estaOcupado(reconectar)) return;
  procesar(reconectar);
  if (await cargarAviso(true)) enfocar($<HTMLElement>('#aviso-cert-titulo'));
});

void cargar();
void cargarAviso();
