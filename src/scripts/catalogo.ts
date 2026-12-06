// Catálogo de cursos (CatalogoCursos.astro) con los 5 estados reales:
//   ideal    → la rejilla con los cursos que pasan los filtros
//   vacío    → ningún curso con estos filtros: "Limpiar filtros"
//   cargando → 6 tarjetas skeleton
//   error    → no cargó la lista: qué pasó + "Reintentar"
//   parcial  → con sesión, la lista cargó pero "tu avance" no: "Reconectar"
//              (en la portada, el parcial es el curso destacado: ver portada.ts)
// Los filtros quedan en la URL (?categoria=&nivel=&q=) sin recargar la página.
// Act. 17: todos los textos salen de t() en el idioma actual (si el catálogo lleva data-i18n-catalogo;
// si no, en español). Al cambiar de idioma (evento "idioma:cambio") se vuelven a pintar las tarjetas.
// Inicio y precio con los formatos regionales de src/i18n (DD/MM/AAAA · hora, S/ 49.90 o "Gratis").
import { ponerEstado, estaOcupado } from './boton';
import { iniciarProgreso, procesar, retroalimentar } from './multimodal';
import { $, $$, anunciar, completarCarga, enfocar, ESPERA_EXITO_MS, esperar, pedirJSON, plantilla, ponerMiniatura, simulacion } from './util';
import { normalizarBusqueda } from '../lib/validacion';
import { formatearFechaHora, formatearPrecio, type Idioma, type Variables } from '../i18n';
import { EVENTO_IDIOMA, idiomaActual, tr } from './idioma';
import { idiomaUI } from './textos';

interface CursoResumen {
  id: number;
  slug: string;
  titulo: string;
  resumen: string;
  /** Act. 17: título y resumen en quechua (null en los cursos del administrador). */
  qu: { titulo: string | null; resumen: string | null } | null;
  en: { titulo: string | null; resumen: string | null } | null;
  categoria: string;
  nivel: 'basico' | 'intermedio' | 'avanzado';
  horas: number;
  clases: number;
  precio: number;
  inicio: string | null;
  etiqueta: 'destacado' | 'nuevo' | null;
  /** Token de la categoría (var(--cat-…)). */
  color: string;
  icono: string;
  /** ID de YouTube del primer video (miniatura), o null. */
  miniatura: string | null;
  buscable: string;
}
interface Avance {
  slug: string;
  porcentaje: number;
  aprobado: boolean;
}

const raiz = document.querySelector<HTMLElement>('[data-catalogo]');
if (raiz) iniciar(raiz);

function iniciar(raiz: HTMLElement): void {
  const simular = simulacion();
  const sufijo = simular ? `?simular=${simular}` : '';
  const conSesion = raiz.dataset.sesion !== undefined;
  const destacadoPrincipal = raiz.dataset.destacadoPrincipal !== undefined;

  const rejilla = $<HTMLUListElement>('[data-rejilla]', raiz);
  const vacio = $<HTMLElement>('[data-region="vacio"]', raiz);
  const error = $<HTMLElement>('[data-region="error"]', raiz);
  const reintentar = $<HTMLElement>('[data-accion="reintentar"]', error);
  const limpiar = $<HTMLButtonElement>('[data-limpiar]', vacio);
  const anuncio = $<HTMLElement>('[data-anuncio-catalogo]', raiz);
  const busqueda = $<HTMLElement>('[data-busqueda]', raiz);
  const botonesCategoria = $$<HTMLButtonElement>('[data-categoria]', raiz);
  const botonesNivel = $$<HTMLButtonElement>('[data-nivel]', raiz);
  const avanceError = raiz.querySelector<HTMLElement>('[data-avance-error]');

  // ─── Idioma ───────────────────────────────────────────────────────
  // idioma       → el de la interfaz (en la portada cambia en vivo con el selector)
  // idiomaCursos → el elegido: título y resumen de los cursos en quechua o inglés si la base los tiene
  const traducido = raiz.dataset.i18nCatalogo !== undefined;
  let idioma: Idioma = traducido ? idiomaActual() : idiomaUI();
  let idiomaCursos: Idioma = idiomaActual();
  const tx = (clave: string, variables?: Variables) => tr(idioma, clave, variables);

  // ─── Filtros (desde la URL) ───────────────────────────────────────
  const url = new URL(window.location.href);
  const filtros = {
    categoria: url.searchParams.get('categoria') ?? '',
    nivel: url.searchParams.get('nivel') ?? '',
    q: (url.searchParams.get('q') ?? '').trim().slice(0, 80),
  };
  if (!botonesCategoria.some((b) => b.dataset.categoria === filtros.categoria)) filtros.categoria = '';
  if (!botonesNivel.some((b) => b.dataset.nivel === filtros.nivel)) filtros.nivel = '';
  // /estados: el vacío se muestra con una combinación de filtros sin cursos.
  if (simular === 'vacio') Object.assign(filtros, { categoria: 'diseno', nivel: 'avanzado', q: '' });

  let cursos: CursoResumen[] = [];
  // Ley de Hick (§5.2): en /catalogo solo UN «Ver curso» va en amarillo, el del mismo curso destacado que
  // muestra la portada (misma regla que cursoDestacado del repositorio: el destacado con el id más bajo; si no
  // hay destacados, el curso con el id más bajo). Se calcula sobre la lista completa, no sobre la filtrada:
  // si los filtros lo ocultan, la rejilla queda sin amarillo (nunca dos).
  let principal: string | null = null;
  const elegirPrincipal = (lista: CursoResumen[]): string | null =>
    [...lista].sort((a, b) => Number(b.etiqueta === 'destacado') - Number(a.etiqueta === 'destacado') || a.id - b.id)[0]?.slug ?? null;
  let avance = new Map<string, Avance>();
  let cargado = false;

  function guardarEnURL(): void {
    if (simular) return; // dentro de /estados la URL no cambia
    const u = new URL(window.location.href);
    for (const [clave, valor] of Object.entries(filtros)) {
      if (valor) u.searchParams.set(clave, valor);
      else u.searchParams.delete(clave);
    }
    history.replaceState(null, '', u);
  }

  function pintarFiltros(): void {
    for (const b of botonesCategoria) b.setAttribute('aria-pressed', String(b.dataset.categoria === filtros.categoria));
    for (const b of botonesNivel) b.setAttribute('aria-pressed', String(b.dataset.nivel === filtros.nivel));
    busqueda.hidden = !filtros.q;
    $<HTMLElement>('[data-busqueda-texto]', busqueda).textContent = filtros.q;
  }

  function filtrados(): CursoResumen[] {
    const palabras = normalizarBusqueda(filtros.q).split(/\s+/).filter((p) => p.length > 1);
    return cursos.filter(
      (c) =>
        (!filtros.categoria || c.categoria === filtros.categoria) &&
        (!filtros.nivel || c.nivel === filtros.nivel) &&
        palabras.every((p) => c.buscable.includes(p)),
    );
  }

  // ─── Pintar ───────────────────────────────────────────────────────
  function tarjeta(c: CursoResumen): DocumentFragment {
    const t = plantilla('curso', raiz);
    const portada = $<HTMLElement>('[data-portada]', t);
    portada.style.setProperty('--portada', c.color);
    $<HTMLElement>('[data-portada-icono]', t).append(plantilla(`icono-${c.icono}`, raiz));
    if (c.etiqueta) $<HTMLElement>('[data-portada-etiqueta]', t).append(plantilla(`etiqueta-${c.etiqueta}`, raiz));
    // Título y resumen en el idioma elegido (lang="qu" / "en") si el curso los tiene; si falta alguno, el original con lang="es".
    const traduccion = idiomaCursos === 'qu' ? c.qu : idiomaCursos === 'en' ? c.en : null;
    for (const [selector, es, otro] of [['[data-titulo]', c.titulo, traduccion?.titulo], ['[data-resumen]', c.resumen, traduccion?.resumen]] as const) {
      const el = $<HTMLElement>(selector, t);
      el.textContent = otro || es;
      el.lang = otro ? idiomaCursos : 'es';
    }
    // Miniatura del primer video (alt = título en el idioma mostrado); si falla queda el color de la categoría.
    ponerMiniatura(portada, c.miniatura, traduccion?.titulo || c.titulo, traduccion?.titulo ? idiomaCursos : 'es');
    $<HTMLElement>('[data-categoria-nombre]', t).textContent = `${tx('catalogo.categoria')}: ${tx(`catalogo.categorias.${c.categoria}`)}`;
    $<HTMLElement>('[data-clases]', t).textContent = tx('catalogo.clases', { n: c.clases });
    $<HTMLElement>('[data-horas]', t).textContent = tx('catalogo.horas', { n: c.horas });
    $<HTMLElement>('[data-nivel]', t).textContent = tx(`catalogo.nivelesTarjeta.${c.nivel}`);
    // "Inicio: 20/11/2026 · 6:00 p. m." (en quechua 18:00) y "Precio: S/ 49.90" o "Gratis"
    $<HTMLElement>('[data-inicio-fila]', t).hidden = !c.inicio;
    if (c.inicio) $<HTMLElement>('[data-inicio]', t).textContent = `${tx('catalogo.inicio')}: ${formatearFechaHora(c.inicio, idioma)}`;
    const precio = c.precio === 0 ? tx('catalogo.gratis') : formatearPrecio(c.precio, idioma);
    $<HTMLElement>('[data-precio]', t).textContent = `${tx('catalogo.precio')}: ${precio}`;
    const ver = $<HTMLAnchorElement>('[data-ver]', t);
    ver.href = `/cursos/${c.slug}`;
    ver.dataset.slug = c.slug;
    const verTitulo = $<HTMLElement>('[data-ver-titulo]', t);
    verTitulo.textContent = `: ${c.titulo}`;
    verTitulo.lang = 'es';
    // Ley de Hick: solo el curso principal lleva la acción amarilla (y solo en /catalogo); los demás
    // destacados conservan la insignia «Destacado» con el botón secundario.
    if (destacadoPrincipal && c.slug === principal) ver.classList.replace('boton--secundario', 'boton--principal');
    pintarAvance(t, c.slug);
    return t;
  }

  function pintarAvance(contenedor: ParentNode, slug: string): void {
    const caja = contenedor.querySelector<HTMLElement>('[data-avance]');
    if (!caja) return;
    const a = avance.get(slug);
    caja.hidden = !a;
    caja.replaceChildren();
    if (!a) return;
    const badge = plantilla(a.aprobado ? 'avance-aprobado' : 'avance-inscrito', raiz);
    $<HTMLElement>('[data-badge-texto]', badge).textContent = a.aprobado ? tx('catalogo.aprobado') : tx('catalogo.inscritoAvance', { n: a.porcentaje });
    caja.append(badge);
  }

  function mostrar(region: 'rejilla' | 'vacio' | 'error'): void {
    rejilla.hidden = region !== 'rejilla';
    vacio.hidden = region !== 'vacio';
    error.hidden = region !== 'error';
  }

  function pintar(anunciarCambio = true): void {
    pintarFiltros();
    const lista = filtrados();
    if (lista.length === 0) {
      mostrar('vacio');
      $<HTMLElement>('h2', vacio).textContent = filtros.q
        ? `${tx('catalogo.vacioBusqueda')} “${filtros.q}”`
        : tx('catalogo.vacioTitulo');
      // Act. 23: si fue una búsqueda, el texto ayuda con lo escrito (no con categorías ni niveles).
      $<HTMLElement>('.vacio__texto', vacio).textContent = tx(filtros.q ? 'catalogo.vacioBusquedaTexto' : 'catalogo.vacioTexto');
      if (anunciarCambio) anunciar(anuncio, tx('catalogo.ningunoAnuncio'));
      return;
    }
    rejilla.replaceChildren(...lista.map(tarjeta));
    mostrar('rejilla');
    if (anunciarCambio) anunciar(anuncio, tx(lista.length === 1 ? 'catalogo.cursoUno' : 'catalogo.cursos', { n: lista.length }));
  }

  // ─── Cargar la lista ──────────────────────────────────────────────
  async function cargar(reintento = false): Promise<boolean> {
    rejilla.setAttribute('aria-busy', 'true');
    // Firma de Progreso (Act. 14): carga automática → gotas solo si tarda más de 1 s, sin campanita al final.
    const progreso = reintento ? null : iniciarProgreso(rejilla, { automatico: true, texto: tx('catalogo.cargando') });
    if (simular === 'cargando') return new Promise(() => {}); // se queda en skeleton (solo /estados)
    const inicio = performance.now();
    try {
      const { respuesta, datos } = await pedirJSON<{ cursos: CursoResumen[] }>(`/api/cursos${sufijo}`);
      if (!respuesta.ok) throw new Error('servidor');
      await completarCarga(inicio);
      if (reintento) {
        retroalimentar(reintentar, 'exito', tx('catalogo.cargados'));
        await esperar(ESPERA_EXITO_MS);
        ponerEstado(reintentar, 'normal');
      }
      cursos = datos.cursos;
      principal = elegirPrincipal(cursos);
      cargado = true;
      pintar(true);
      return true;
    } catch {
      await completarCarga(inicio);
      mostrar('error');
      if (reintento) retroalimentar(reintentar, 'error', tx('catalogo.siguenSinCargar'));
      else anunciar(anuncio, tx('catalogo.errorAnuncio'));
      return false;
    } finally {
      progreso?.detener(); // el resultado ya se anuncia arriba
      rejilla.setAttribute('aria-busy', 'false');
    }
  }

  // ─── Avance del estudiante (solo con sesión; si falla, parcial) ────
  async function cargarAvance(reintento = false): Promise<boolean> {
    if (!conSesion || !avanceError) return true;
    if (simular === 'cargando') return false;
    const boton = $<HTMLElement>('[data-accion="reconectar"]', avanceError);
    const inicio = performance.now();
    try {
      const { respuesta, datos } = await pedirJSON<{ avance: Avance[] }>(`/api/mi-avance${sufijo}`);
      if (!respuesta.ok) throw new Error('servidor');
      await completarCarga(inicio);
      if (reintento) {
        retroalimentar(boton, 'exito', tx('catalogo.avanceCargado'));
        await esperar(ESPERA_EXITO_MS);
        ponerEstado(boton, 'normal');
      }
      avanceError.hidden = true;
      avance = new Map(datos.avance.map((a) => [a.slug, a]));
      for (const li of $$<HTMLElement>('.curso', rejilla)) {
        const slug = li.querySelector<HTMLElement>('[data-ver]')?.dataset.slug;
        if (slug) pintarAvance(li, slug);
      }
      return true;
    } catch {
      await completarCarga(inicio);
      avanceError.hidden = false;
      if (reintento) retroalimentar(boton, 'error', tx('catalogo.avanceSigue'));
      return false;
    }
  }

  // ─── Eventos ──────────────────────────────────────────────────────
  function cambiar(cambio: Partial<typeof filtros>): void {
    Object.assign(filtros, cambio);
    guardarEnURL();
    if (cargado) pintar();
    else pintarFiltros();
  }

  for (const b of botonesCategoria) b.addEventListener('click', () => cambiar({ categoria: b.dataset.categoria ?? '' }));
  for (const b of botonesNivel) b.addEventListener('click', () => cambiar({ nivel: b.dataset.nivel ?? '' }));
  $<HTMLButtonElement>('[data-quitar-busqueda]', busqueda).addEventListener('click', () => {
    cambiar({ q: '' });
    enfocar(botonesCategoria[0]);
  });
  limpiar.addEventListener('click', () => {
    // Firma de Cancelación (Act. 14): se deshacen los filtros.
    retroalimentar(limpiar, 'cancelacion', tx('catalogo.filtrosQuitados'));
    cambiar({ categoria: '', nivel: '', q: '' });
    enfocar(botonesCategoria[0]); // el botón desaparece: el foco va al inicio de los filtros
  });

  reintentar.addEventListener('click', async () => {
    if (estaOcupado(reintentar)) return;
    procesar(reintentar);
    if (await cargar(true)) enfocar(botonesCategoria[0]);
  });

  if (avanceError) {
    const boton = $<HTMLElement>('[data-accion="reconectar"]', avanceError);
    boton.addEventListener('click', async () => {
      if (estaOcupado(boton)) return;
      procesar(boton);
      await cargarAvance(true);
    });
  }

  // Cambio de idioma sin recargar: los textos fijos ya los cambió idioma.ts; aquí se repintan
  // las tarjetas, el vacío y las insignias de avance (sin anunciar: el selector ya avisa).
  if (traducido) {
    document.addEventListener(EVENTO_IDIOMA, (e) => {
      idioma = (e as CustomEvent<Idioma>).detail;
      idiomaCursos = idioma;
      anuncio.textContent = ''; // el último aviso ("6 cursos") quedaría en el idioma anterior
      if (cargado) pintar(false);
    });
  }

  // ─── Arranque: la lista y el avance se piden a la vez ─────────────
  pintarFiltros();
  void Promise.all([cargar(), cargarAvance()]).then(() => {
    // Si el avance llegó antes que la lista, se vuelve a pintar con él.
    if (cargado && avance.size) for (const li of $$<HTMLElement>('.curso', rejilla)) {
      const slug = li.querySelector<HTMLElement>('[data-ver]')?.dataset.slug;
      if (slug) pintarAvance(li, slug);
    }
  });
}
