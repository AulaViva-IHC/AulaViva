// Clase: índice del curso + progreso (/api/indice, aparte → cargando y parcial reales)
// y "Marcar como completada" con el bucle perceptual completo (Act. 10) y §5.8:
//   presionar (< 50 ms, escucha global) → "Guardando…" con giro y micro barra (50 ms)
//   → éxito: verde con check, earcon y vibración de éxito, "Clase marcada…" por aria-live (~200 ms)
//   → error: sacudida, earcon grave y el mensaje de qué hacer.
// Después del éxito la acción principal pasa a ser "Siguiente clase" o "Ir a la evaluación" (al 100 %).
// PWA: sin red, "Marcar como completada" queda en la cola del dispositivo (IndexedDB, scripts/pwa.ts) con la
// etiqueta "Por enviar al reconectar"; el service worker la envía al volver la red. Sin red, el video de
// YouTube se reemplaza por un mensaje (no se puede guardar en el dispositivo).
import { ponerEstado, estaOcupado } from './boton';
import { procesar, retroalimentar } from './multimodal';
import { $, anunciar, completarCarga, enfocar, ESPERA_EXITO_MS, esperar, pedirJSON, plantilla, simulacion } from './util';
import { tx } from './textos';
import { sinRed } from './conexion';
import { EVENTO_SINCRONIZADO, clasesPendientes, encolarAvance } from './pwa';

interface ClaseIndice {
  id: number;
  codigo: string;
  titulo: string;
  duracionMin: number;
  completada: boolean;
}
interface Indice {
  modulos: { numero: number; titulo: string; completado: boolean; clases: ClaseIndice[] }[];
  completadas: number;
  total: number;
  porcentaje: number;
  evaluacion: { existe: boolean; habilitada: boolean; aprobada: boolean; intentosUsados: number; intentosMax: number };
}

const raiz = document.querySelector<HTMLElement>('[data-clase]');
if (raiz) iniciar(raiz);

function iniciar(raiz: HTMLElement): void {
  const simular = simulacion();
  const sufijo = simular ? `simular=${simular}` : '';
  const claseId = Number(raiz.dataset.claseId);
  const cursoId = Number(raiz.dataset.cursoId);

  const progreso = $<HTMLElement>('[data-progreso]', raiz);
  const indice = $<HTMLElement>('[data-indice]', raiz);
  const cargando = $<HTMLElement>('[data-indice-cargando]', indice);
  const lista = $<HTMLElement>('[data-indice-lista]', indice);
  const error = $<HTMLElement>('[data-indice-error]', indice);
  const reconectar = $<HTMLElement>('[data-accion="reconectar"]', error);
  const anuncio = $<HTMLElement>('[data-anuncio-clase]', raiz);

  const completarCaja = $<HTMLElement>('[data-completar-caja]', raiz);
  const completar = $<HTMLButtonElement>('[data-completar]', raiz);
  const seguirCaja = $<HTMLElement>('[data-seguir-caja]', raiz);
  const seguir = $<HTMLAnchorElement>('[data-seguir]', raiz);
  const hecha = $<HTMLElement>('[data-hecha]', raiz);
  const errorCompletar = $<HTMLElement>('[data-completar-error]', raiz);
  const porEnviar = $<HTMLElement>('[data-por-enviar]', raiz);

  let ultimoIndice: Indice | null = null;

  const crear = <K extends keyof HTMLElementTagNameMap>(etiqueta: K, clase?: string, texto?: string) => {
    const el = document.createElement(etiqueta);
    if (clase) el.className = clase;
    if (texto !== undefined) el.textContent = texto;
    return el;
  };

  // ─── Pintar progreso e índice ─────────────────────────────────────
  /** Módulos y clases son contenido en español: lang="es" si la interfaz no lo es. */
  const conLangEs = (el: HTMLElement) => {
    if (document.documentElement.lang !== 'es') el.lang = 'es';
    return el;
  };

  function pintarProgreso(i: Indice): void {
    $<HTMLElement>('[data-progreso-texto]', progreso).textContent = tx('clase.progresoTexto', { completadas: i.completadas, total: i.total, porcentaje: i.porcentaje });
    const barra = $<HTMLElement>('[data-progreso-barra]', progreso);
    void barra.offsetWidth;
    barra.style.width = `${i.porcentaje}%`;
    progreso.setAttribute('aria-busy', 'false');
  }

  function marca(estado: 'hecha' | 'actual' | 'pendiente'): HTMLElement {
    const m = crear('span', `marca marca--${estado}`);
    m.setAttribute('aria-hidden', 'true');
    if (estado === 'hecha') m.append(plantilla('ic-check', raiz));
    return m;
  }

  function filaEvaluacion(i: Indice): HTMLElement {
    const { existe, habilitada, aprobada, intentosUsados, intentosMax } = i.evaluacion;
    const quedan = intentosMax - intentosUsados;
    const textos = crear('span');
    let el: HTMLElement;
    if (aprobada) {
      el = crear('a', 'evaluacion-i');
      (el as HTMLAnchorElement).href = `/resultado/${cursoId}`;
      textos.append(crear('span', 'evaluacion-i__titulo', tx('clase.evaluacionFinal')), crear('span', 'evaluacion-i__texto', tx('clase.evaluacionAprobada')));
      el.append(marca('hecha'), textos);
    } else if (habilitada && quedan > 0) {
      el = crear('a', 'evaluacion-i');
      (el as HTMLAnchorElement).href = `/evaluacion/${cursoId}`;
      textos.append(
        crear('span', 'evaluacion-i__titulo', tx('clase.evaluacionFinal')),
        crear('span', 'evaluacion-i__texto', quedan === 1 ? tx('clase.quedaUno') : tx('clase.quedan', { n: quedan })),
      );
      el.append(plantilla('ic-portapapeles', raiz), textos);
    } else {
      el = crear('div', 'evaluacion-i');
      textos.append(
        crear('span', 'evaluacion-i__titulo', tx('clase.evaluacionFinal')),
        crear(
          'span',
          'evaluacion-i__texto',
          !existe ? tx('clase.sinEvaluacion') : habilitada ? tx('clase.usaste', { n: intentosMax }) : tx('clase.seHabilita'),
        ),
      );
      el.append(plantilla('ic-candado', raiz), textos);
    }
    return el;
  }

  function pintarIndice(i: Indice): void {
    ultimoIndice = i;
    $<HTMLElement>('[data-indice-resumen]', indice).textContent = tx('clase.completadas', { completadas: i.completadas, total: i.total });
    const abiertos = new Set(
      [...lista.querySelectorAll<HTMLDetailsElement>('details[open]')].map((d) => d.dataset.modulo),
    );
    lista.replaceChildren(
      ...i.modulos.map((m) => {
        const tieneActual = m.clases.some((c) => c.id === claseId);
        const det = crear('details', 'modulo-i');
        det.dataset.modulo = String(m.numero);
        // Ley de Miller: los módulos terminados se pliegan; el actual queda abierto.
        det.open = tieneActual || abiertos.has(String(m.numero));
        const resumen = crear('summary', 'modulo-i__resumen');
        resumen.append(
          marca(m.completado ? 'hecha' : 'pendiente'),
          conLangEs(crear('span', 'clase-i__titulo', `${tx('clase.moduloTitulo', { n: m.numero })}${m.titulo}`)),
          m.completado ? crear('span', 'modulo-i__estado', tx('clase.completado')) : plantilla('ic-chevron', raiz),
        );
        const ol = crear('ol', 'modulo-i__clases');
        for (const c of m.clases) {
          const a = crear('a', 'clase-i');
          a.href = `/clase/${c.id}`;
          const actual = c.id === claseId;
          if (actual) a.setAttribute('aria-current', 'page');
          a.append(
            marca(c.completada ? 'hecha' : actual ? 'actual' : 'pendiente'),
            conLangEs(crear('span', 'clase-i__titulo', `${c.codigo} ${c.titulo}`)),
            crear('span', 'clase-i__min', `${c.duracionMin} min`),
          );
          const estado = crear('span', 'solo-lector', c.completada ? tx('clase.estadoCompletada') : actual ? tx('clase.estadoActual') : tx('clase.estadoPendiente'));
          a.append(estado);
          const li = crear('li');
          li.append(a);
          ol.append(li);
        }
        det.append(resumen, ol);
        return det;
      }),
      filaEvaluacion(i),
    );
    cargando.hidden = true;
    error.hidden = true;
    lista.hidden = false;
    indice.setAttribute('aria-busy', 'false');
  }

  // ─── Cargar el índice ─────────────────────────────────────────────
  async function cargar(reintento = false): Promise<boolean> {
    if (simular === 'cargando') return new Promise(() => {});
    const inicio = performance.now();
    try {
      const { respuesta, datos } = await pedirJSON<Indice>(`/api/indice?curso=${cursoId}${sufijo ? `&${sufijo}` : ''}`);
      if (respuesta.status === 401) {
        window.location.assign(`/login?volver=/clase/${claseId}`);
        return false;
      }
      if (!respuesta.ok) throw new Error('servidor');
      await completarCarga(inicio);
      if (reintento) {
        retroalimentar(reconectar, 'exito', tx('clase.indiceCargado'));
        await esperar(ESPERA_EXITO_MS);
        ponerEstado(reconectar, 'normal');
      }
      pintarProgreso(datos);
      pintarIndice(datos);
      prepararSiguiente(datos, raiz.dataset.completada !== undefined, null);
      return true;
    } catch {
      await completarCarga(inicio);
      cargando.hidden = true;
      lista.hidden = true;
      error.hidden = false;
      indice.setAttribute('aria-busy', 'false');
      $<HTMLElement>('[data-progreso-texto]', progreso).textContent = tx('clase.noDisponibleCorto');
      progreso.setAttribute('aria-busy', 'false');
      if (reintento) retroalimentar(reconectar, 'error', tx('clase.indiceSigue'));
      return false;
    }
  }

  // ─── Acción principal después de completar ───────────────────────
  /** Muestra "Siguiente clase" / "Ir a la evaluación" en lugar de "Marcar como completada". */
  function prepararSiguiente(i: Indice | null, completada: boolean, siguienteApi: { id: number; codigo: string; titulo: string } | null): void {
    if (!completada) {
      completarCaja.hidden = false;
      seguirCaja.hidden = true;
      hecha.hidden = true;
      return;
    }
    hecha.hidden = false;
    const texto = $<HTMLElement>('[data-seguir-texto]', seguir);
    if (i?.evaluacion.aprobada) {
      seguir.href = `/resultado/${cursoId}`;
      texto.textContent = tx('clase.verResultado');
    } else if (i?.evaluacion.habilitada && i.evaluacion.intentosUsados >= i.evaluacion.intentosMax) {
      // Usó sus intentos sin aprobar: la evaluación ya no se abre, lo que queda es su resultado.
      seguir.href = `/resultado/${cursoId}`;
      texto.textContent = tx('clase.verResultado');
    } else if (i?.evaluacion.habilitada) {
      seguir.href = `/evaluacion/${cursoId}`;
      texto.textContent = tx('clase.irEvaluacion');
    } else if (siguienteApi) {
      seguir.href = `/clase/${siguienteApi.id}`;
      texto.textContent = `Siguiente: ${siguienteApi.codigo}`;
      seguir.setAttribute('aria-label', tx('clase.siguienteEtiqueta', { clase: `${siguienteApi.codigo} ${siguienteApi.titulo}` }));
    } else if (raiz.dataset.siguiente) {
      seguir.href = `/clase/${raiz.dataset.siguiente}`;
      texto.textContent = tx('clase.siguiente');
      seguir.setAttribute('aria-label', tx('clase.siguienteEtiqueta', { clase: raiz.dataset.siguienteTexto ?? '' }));
    } else {
      seguir.href = '/mis-cursos';
      texto.textContent = tx('clase.volverMisCursos');
    }
    completarCaja.hidden = true;
    seguirCaja.hidden = false;
  }

  // ─── Marcar como completada ───────────────────────────────────────
  completar.addEventListener('click', async () => {
    if (estaOcupado(completar)) return; // ningún envío doble
    procesar(completar); // 50 ms: "Guardando…"
    errorCompletar.hidden = true;
    const inicio = performance.now();
    let status = 0;
    let datos: { indice?: Indice; siguiente?: { id: number; codigo: string; titulo: string } | null; mensaje?: string } = {};
    // Sin red: a la cola del dispositivo (si hay service worker); se envía sola al reconectar.
    if (sinRed() && !simular && (await encolarAvance(claseId))) {
      await completarCarga(inicio);
      retroalimentar(completar, 'exito', tx('pwa.claseGuardadaLocal'));
      marcarPorEnviar();
      await esperar(ESPERA_EXITO_MS);
      ponerEstado(completar, 'normal');
      prepararSiguiente(ultimoIndice, true, null);
      enfocar(seguir);
      return;
    }
    try {
      const r = await pedirJSON<typeof datos>(`/api/progreso${sufijo ? `?${sufijo}` : ''}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clase: claseId }),
      });
      status = r.respuesta.status;
      datos = r.datos;
    } catch (e) {
      datos.mensaje =
        (e as Error).message === 'sin-conexion'
          ? tx('clase.sinRed')
          : tx('clase.servidor');
    }
    await completarCarga(inicio);

    if (status === 200 && datos.indice) {
      const i = datos.indice;
      const fin = i.evaluacion.habilitada && !i.evaluacion.aprobada;
      retroalimentar(
        completar,
        'exito',
        fin ? tx('clase.todas') : tx('clase.llevas', { n: i.porcentaje }),
      );
      raiz.dataset.completada = '';
      pintarProgreso(i);
      pintarIndice(i); // también si antes no había cargado: llegó con la respuesta
      await esperar(ESPERA_EXITO_MS); // se alcanza a ver el verde con check
      ponerEstado(completar, 'normal');
      prepararSiguiente(i, true, datos.siguiente ?? null);
      enfocar(seguir);
      return;
    }
    if (status === 401) {
      datos.mensaje = datos.mensaje ?? tx('clase.sesion');
    }
    const texto = datos.mensaje ?? tx('clase.noGuardado');
    $<HTMLElement>('[data-completar-error-texto]', errorCompletar).textContent = texto;
    errorCompletar.hidden = false;
    retroalimentar(completar, 'error', texto);
  });

  // ─── PWA: avance en la cola del dispositivo ───────────────────────
  /** La clase quedó marcada en este dispositivo: etiqueta "Por enviar" y progreso local hasta sincronizar. */
  function marcarPorEnviar(): void {
    raiz.dataset.completada = '';
    porEnviar.hidden = false;
    if (!ultimoIndice) return;
    const i: Indice = structuredClone(ultimoIndice);
    let cambio = false;
    for (const m of i.modulos) {
      for (const c of m.clases) {
        if (c.id !== claseId || c.completada) continue;
        c.completada = true;
        cambio = true;
      }
      m.completado = m.clases.every((c) => c.completada);
    }
    if (!cambio) return;
    i.completadas += 1;
    i.porcentaje = Math.round((i.completadas / Math.max(1, i.total)) * 100);
    ultimoIndice = i;
    pintarProgreso(i);
    pintarIndice(i);
  }

  async function revisarCola(): Promise<void> {
    const pendiente = (await clasesPendientes()).includes(claseId);
    if (pendiente) {
      marcarPorEnviar();
      prepararSiguiente(ultimoIndice, true, null);
    } else if (!porEnviar.hidden) {
      porEnviar.hidden = true; // ya se envió: el índice del servidor manda
      void cargar();
    }
  }
  document.addEventListener(EVENTO_SINCRONIZADO, () => void revisarCola());

  // ─── PWA: video sin red ───────────────────────────────────────────
  const video = raiz.querySelector<HTMLIFrameElement>('[data-video]');
  const videoSinRed = raiz.querySelector<HTMLElement>('[data-video-sin-red]');
  let videoFallo = false;
  function pintarVideo(): void {
    if (!video || !videoSinRed) return;
    const sin = sinRed();
    if (sin) videoFallo = true;
    video.hidden = sin;
    videoSinRed.hidden = !sin;
    // Volvió la red: el reproductor que no pudo cargar se vuelve a pedir.
    if (!sin && videoFallo) {
      videoFallo = false;
      video.src = video.src;
    }
  }
  window.addEventListener('offline', pintarVideo);
  window.addEventListener('online', pintarVideo);
  pintarVideo();

  reconectar.addEventListener('click', async () => {
    if (estaOcupado(reconectar)) return;
    procesar(reconectar);
    if (await cargar(true)) enfocar($<HTMLElement>('#indice-titulo'));
  });

  // Sin esperar al índice: el estado inicial del botón sale de lo que sabe el servidor.
  prepararSiguiente(ultimoIndice, raiz.dataset.completada !== undefined, null);
  void cargar()
    .then((ok) => {
      if (ok) anunciar(anuncio, tx('clase.indiceListo'));
    })
    .finally(() => void revisarCola());
}
