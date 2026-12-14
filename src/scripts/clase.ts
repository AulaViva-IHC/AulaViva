// Clase: índice del curso + progreso (/api/indice, aparte → cargando y parcial reales)
// y "Marcar como completada" con el bucle perceptual completo (Act. 10) y §5.8:
//   presionar (< 50 ms, escucha global) → "Guardando…" con giro y micro barra (50 ms)
//   → éxito: verde con check, earcon y vibración de éxito, "Clase marcada…" por aria-live (~200 ms)
//   → error: sacudida, earcon grave y el mensaje de qué hacer.
// Después del éxito la acción principal pasa a "Siguiente clase", "Ir a la evaluación del módulo N" o
// "Ir a la evaluación" (al 100 %), y aparece "Deshacer" 8 s (scripts/deshacer.ts); "Desmarcar" la quita.
// Avance en orden (db/08): el índice muestra las clases bloqueadas con candado y por qué, y al final de cada
// módulo su evaluación (bloqueada / pendiente / aprobada con nota).
// Video (YouTube IFrame Player API): se cuentan solo los segundos realmente vistos (adelantar no suma) y se
// envían a /api/video cada 10 s, al pausar y al salir (sendBeacon). "Marcar como completada" queda
// deshabilitado (aria-disabled) hasta el 70 %, con "Mira el video para completar (45 %)" y una barra.
// PWA: sin red, "Marcar como completada" queda en la cola del dispositivo (IndexedDB, scripts/pwa.ts), con lo
// visto del video, y la etiqueta "Por enviar al reconectar"; el service worker la envía al volver la red.
// Sin red, el video de YouTube se reemplaza por un mensaje (no se puede guardar en el dispositivo).
import { ponerEstado, estaOcupado, textoAbriendoSegunDestino } from './boton';
import { procesar, retroalimentar } from './multimodal';
import { $, anunciar, completarCarga, enfocar, ESPERA_EXITO_MS, esperar, pedirJSON, plantilla, simulacion } from './util';
import { tx } from './textos';
import { faltaParaCertificado, type FaltaCertificado } from './falta-certificado';
import { sinRed } from './conexion';
import { ofrecerDeshacer } from './deshacer';
import { EVENTO_SINCRONIZADO, clasesPendientes, encolarAvance } from './pwa';

type Bloqueo = { tipo: 'clase'; id: number; codigo: string } | { tipo: 'modulo'; id: number; numero: number };
interface ClaseIndice {
  id: number;
  codigo: string;
  titulo: string;
  duracionMin: number;
  completada: boolean;
  abierta: boolean;
  bloqueo: Bloqueo | null;
}
interface ModuloIndice {
  id: number;
  numero: number;
  titulo: string;
  completado: boolean;
  clases: ClaseIndice[];
  evaluacion: { existe: boolean; estado: 'bloqueada' | 'pendiente' | 'aprobada'; nota: number | null };
}
interface Indice {
  modulos: ModuloIndice[];
  completadas: number;
  total: number;
  porcentaje: number;
  evaluacion: { existe: boolean; habilitada: boolean; aprobada: boolean; intentosUsados: number; intentosMax: number; modulosPendientes: number };
  /** Act. 26: qué falta para el certificado (IndiceCurso.certificado); null en la vista previa del admin. */
  certificado: FaltaCertificado | null;
  vistaPrevia: boolean;
}
type Tramo = [number, number];

const raiz = document.querySelector<HTMLElement>('[data-clase]');
if (raiz) iniciar(raiz);

function iniciar(raiz: HTMLElement): void {
  const simular = simulacion();
  const sufijo = simular ? `simular=${simular}` : '';
  const claseId = Number(raiz.dataset.claseId);
  const cursoId = Number(raiz.dataset.cursoId);
  const vistaPrevia = raiz.dataset.vistaPrevia !== undefined;
  const MINIMO = Number(raiz.dataset.videoMinimo) || 70;

  const progreso = raiz.querySelector<HTMLElement>('[data-progreso]');
  const indice = $<HTMLElement>('[data-indice]', raiz);
  const cargando = $<HTMLElement>('[data-indice-cargando]', indice);
  const lista = $<HTMLElement>('[data-indice-lista]', indice);
  const error = $<HTMLElement>('[data-indice-error]', indice);
  const reconectar = $<HTMLElement>('[data-accion="reconectar"]', error);
  const anuncio = $<HTMLElement>('[data-anuncio-clase]', raiz);

  const completarCaja = raiz.querySelector<HTMLElement>('[data-completar-caja]');
  const completar = raiz.querySelector<HTMLButtonElement>('[data-completar]');
  const seguirCaja = $<HTMLElement>('[data-seguir-caja]', raiz);
  const seguir = $<HTMLAnchorElement>('[data-seguir]', raiz);
  const hecha = $<HTMLElement>('[data-hecha]', raiz);
  const desmarcar = raiz.querySelector<HTMLButtonElement>('[data-desmarcar]');
  const errorCompletar = $<HTMLElement>('[data-completar-error]', raiz);
  const porEnviar = $<HTMLElement>('[data-por-enviar]', raiz);
  const visto = raiz.querySelector<HTMLElement>('[data-visto]');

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

  /** Act. 26: «Tu certificado: Te faltan 10 clases y la evaluación» (mismo texto que Mis certificados). */
  const faltaCert = raiz.querySelector<HTMLElement>('[data-falta-cert]');
  function pintarCertificado(i: Indice | null): void {
    if (!faltaCert) return;
    faltaCert.setAttribute('aria-busy', 'false');
    if (!i?.certificado) {
      faltaCert.hidden = true; // el índice no cargó (parcial): no se inventa un resumen
      return;
    }
    faltaCert.hidden = false;
    $<HTMLElement>('[data-falta-cert-texto]', faltaCert).textContent = faltaParaCertificado(i.certificado);
  }

  function pintarProgreso(i: Indice): void {
    pintarCertificado(i);
    if (!progreso) return;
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

  const textoBloqueo = (b: Bloqueo) =>
    b.tipo === 'clase' ? tx('clase.bloqueadaClase', { codigo: b.codigo }) : tx('clase.bloqueadaModulo', { n: b.numero });

  function filaEvaluacion(i: Indice): HTMLElement {
    const { existe, habilitada, aprobada, intentosUsados, intentosMax, modulosPendientes } = i.evaluacion;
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
      const texto = !existe
        ? tx('clase.sinEvaluacion')
        : habilitada || (i.porcentaje >= 100 && modulosPendientes === 0 && intentosUsados >= intentosMax)
          ? tx('clase.usaste', { n: intentosMax })
          : i.porcentaje >= 100 && modulosPendientes > 0
            ? tx('clase.faltanModulos', { n: modulosPendientes })
            : tx('clase.seHabilita');
      textos.append(crear('span', 'evaluacion-i__titulo', tx('clase.evaluacionFinal')), crear('span', 'evaluacion-i__texto', texto));
      el.append(plantilla('ic-candado', raiz), textos);
    }
    return el;
  }

  /** Evaluación del módulo al final de su lista: bloqueada (faltan clases), pendiente o aprobada con la nota. */
  function filaEvaluacionModulo(m: ModuloIndice): HTMLElement | null {
    if (!m.evaluacion.existe) return null;
    const titulo = tx('clase.evaluacionModulo', { n: m.numero });
    const textos = crear('span');
    let el: HTMLElement;
    if (m.evaluacion.estado === 'aprobada') {
      el = crear('a', 'evaluacion-i');
      (el as HTMLAnchorElement).href = `/resultado/${cursoId}?modulo=${m.id}`;
      textos.append(
        crear('span', 'evaluacion-i__titulo', titulo),
        crear('span', 'evaluacion-i__texto', tx('clase.moduloAprobado', { nota: m.evaluacion.nota ?? '' })),
      );
      el.append(marca('hecha'), textos);
    } else if (m.evaluacion.estado === 'pendiente') {
      el = crear('a', 'evaluacion-i');
      (el as HTMLAnchorElement).href = `/evaluacion/${cursoId}?modulo=${m.id}`;
      textos.append(crear('span', 'evaluacion-i__titulo', titulo), crear('span', 'evaluacion-i__texto', tx('clase.moduloPendiente')));
      el.append(plantilla('ic-portapapeles', raiz), textos);
    } else {
      el = crear('div', 'evaluacion-i');
      textos.append(crear('span', 'evaluacion-i__titulo', titulo), crear('span', 'evaluacion-i__texto', tx('clase.moduloBloqueado')));
      el.append(plantilla('ic-candado', raiz), textos);
    }
    const li = crear('li');
    li.append(el);
    return li;
  }

  function pintarIndice(i: Indice): void {
    ultimoIndice = i;
    $<HTMLElement>('[data-indice-resumen]', indice).textContent = i.vistaPrevia
      ? tx('clase.vistaPreviaIndice')
      : tx('clase.completadas', { completadas: i.completadas, total: i.total });
    const abiertos = new Set([...lista.querySelectorAll<HTMLDetailsElement>('details[open]')].map((d) => d.dataset.modulo));
    lista.replaceChildren(
      ...i.modulos.map((m) => {
        const tieneActual = m.clases.some((c) => c.id === claseId);
        const det = crear('details', 'modulo-i');
        det.dataset.modulo = String(m.numero);
        // Ley de Miller: los módulos terminados se pliegan; el actual queda abierto.
        det.open = tieneActual || abiertos.has(String(m.numero));
        const terminado = m.completado && (!m.evaluacion.existe || m.evaluacion.estado === 'aprobada');
        const resumen = crear('summary', 'modulo-i__resumen');
        resumen.append(
          marca(terminado ? 'hecha' : 'pendiente'),
          conLangEs(crear('span', 'clase-i__titulo', `${tx('clase.moduloTitulo', { n: m.numero })}${m.titulo}`)),
          terminado ? crear('span', 'modulo-i__estado', tx('clase.completado')) : plantilla('ic-chevron', raiz),
        );
        const ol = crear('ol', 'modulo-i__clases');
        for (const c of m.clases) {
          const actual = c.id === claseId;
          const li = crear('li');
          if (!c.abierta && !actual) {
            // Bloqueada: no es enlace; candado + por qué.
            const div = crear('div', 'clase-i clase-i--bloqueada');
            const textos = crear('span', 'clase-i__textos');
            textos.append(conLangEs(crear('span', 'clase-i__titulo', `${c.codigo} ${c.titulo}`)));
            if (c.bloqueo) textos.append(crear('span', 'clase-i__bloqueo', textoBloqueo(c.bloqueo)));
            div.append(plantilla('ic-candado-chico', raiz), textos, crear('span', 'clase-i__min', `${c.duracionMin} min`));
            div.append(crear('span', 'solo-lector', tx('clase.estadoBloqueada')));
            li.append(div);
          } else {
            const a = crear('a', 'clase-i');
            a.href = `/clase/${c.id}`;
            if (actual) a.setAttribute('aria-current', 'page');
            // Nunca solo color: completada y actual llevan su marca (check / punto) y su nombre visible en una
            // segunda línea bajo el título (como el motivo de las bloqueadas); pendiente, el círculo vacío y el
            // texto para lector.
            const etiqueta = c.completada ? tx('clase.etiquetaCompletada') : actual ? tx('clase.etiquetaActual') : '';
            const textos = crear('span', 'clase-i__textos');
            textos.append(conLangEs(crear('span', 'clase-i__titulo', `${c.codigo} ${c.titulo}`)));
            if (etiqueta) textos.append(crear('span', 'clase-i__min clase-i__estado', etiqueta));
            a.append(
              marca(c.completada ? 'hecha' : actual ? 'actual' : 'pendiente'),
              textos,
              crear('span', 'clase-i__min', `${c.duracionMin} min`),
            );
            if (!etiqueta) a.append(crear('span', 'solo-lector', tx('clase.estadoPendiente')));
            li.append(a);
          }
          ol.append(li);
        }
        const evm = filaEvaluacionModulo(m);
        if (evm) ol.append(evm);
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
      pintarCertificado(null);
      if (progreso) {
        $<HTMLElement>('[data-progreso-texto]', progreso).textContent = tx('clase.noDisponibleCorto');
        progreso.setAttribute('aria-busy', 'false');
      }
      if (reintento) retroalimentar(reconectar, 'error', tx('clase.indiceSigue'));
      return false;
    }
  }

  // ─── Acción principal después de completar ───────────────────────
  /** Muestra "Siguiente clase" / "Ir a la evaluación…" en lugar de "Marcar como completada". */
  function prepararSiguiente(i: Indice | null, completada: boolean, siguienteApi: { id: number; codigo: string; titulo: string } | null): void {
    const texto = $<HTMLElement>('[data-seguir-texto]', seguir);
    seguir.removeAttribute('aria-label');
    if (vistaPrevia) {
      // El administrador: solo navega entre clases.
      hecha.hidden = true;
      if (raiz.dataset.siguiente) {
        seguir.href = `/clase/${raiz.dataset.siguiente}`;
        texto.textContent = tx('clase.siguiente');
        seguir.setAttribute('aria-label', tx('clase.siguienteEtiqueta', { clase: raiz.dataset.siguienteTexto ?? '' }));
        seguirCaja.hidden = false;
      }
      return;
    }
    if (!completada) {
      if (completarCaja) completarCaja.hidden = false;
      seguirCaja.hidden = true;
      hecha.hidden = true;
      if (visto) visto.hidden = false;
      return;
    }
    hecha.hidden = false;
    if (visto) visto.hidden = true;
    const moduloActual = i?.modulos.find((m) => m.clases.some((c) => c.id === claseId));
    const sig = siguienteApi ?? (raiz.dataset.siguiente ? { id: Number(raiz.dataset.siguiente), codigo: raiz.dataset.siguienteCodigo ?? '', titulo: raiz.dataset.siguienteTexto ?? '' } : null);
    if (i?.evaluacion.aprobada || (i?.evaluacion.habilitada === false && i.porcentaje >= 100 && i.evaluacion.modulosPendientes === 0 && i.evaluacion.intentosUsados >= i.evaluacion.intentosMax && i.evaluacion.existe)) {
      seguir.href = `/resultado/${cursoId}`;
      texto.textContent = tx('clase.verResultado');
    } else if (i?.evaluacion.habilitada) {
      seguir.href = `/evaluacion/${cursoId}`;
      texto.textContent = tx('clase.irEvaluacion');
    } else if (moduloActual?.completado && moduloActual.evaluacion.existe && moduloActual.evaluacion.estado === 'pendiente') {
      // Terminó el módulo: lo que toca es su evaluación (la siguiente clase se abre al aprobarla).
      seguir.href = `/evaluacion/${cursoId}?modulo=${moduloActual.id}`;
      texto.textContent = tx('clase.irEvaluacionModulo', { n: moduloActual.numero });
    } else if (sig) {
      seguir.href = `/clase/${sig.id}`;
      texto.textContent = tx('clase.siguiente');
      seguir.setAttribute('aria-label', tx('clase.siguienteEtiqueta', { clase: siguienteApi ? `${siguienteApi.codigo} ${siguienteApi.titulo}` : sig.titulo }));
    } else {
      seguir.href = '/mis-cursos';
      texto.textContent = tx('clase.volverMisCursos');
    }
    textoAbriendoSegunDestino(seguir, tx('clase.abriendoClase'), tx('comun.abriendoEvaluacion'), tx('comun.abriendo'));
    if (completarCaja) completarCaja.hidden = true;
    seguirCaja.hidden = false;
  }

  function mostrarError(texto: string): void {
    $<HTMLElement>('[data-completar-error-texto]', errorCompletar).textContent = texto;
    errorCompletar.hidden = false;
  }

  // ─── Video: segundos realmente vistos (YouTube IFrame Player API) ─
  let porcentajeServidor = Number(raiz.dataset.videoPorcentaje) || 0;
  let duracion = Number(raiz.dataset.videoDuracion) || 0;
  let pendientes: Tramo[] = []; // tramos vistos aún sin enviar
  let actual: Tramo | null = null; // el tramo que se está viendo
  let ultimoT: number | null = null;
  let segundosNuevos = 0; // vistos desde el último envío (estimación local)
  let envio: Promise<void> | null = null;

  function pintarVisto(porcentaje: number): void {
    if (!visto || !completar) return;
    const p = Math.max(0, Math.min(100, Math.floor(porcentaje)));
    const listo = porcentajeServidor >= MINIMO;
    const texto = listo ? tx('clase.videoListo') : tx('clase.videoMira', { n: p });
    $<HTMLElement>('[data-visto-texto]', visto).textContent = texto;
    $<HTMLElement>('[data-visto-barra]', visto).style.width = `${listo ? Math.max(p, porcentajeServidor) : p}%`;
    const ayuda = raiz.querySelector<HTMLElement>('[data-visto-ayuda]');
    if (ayuda) ayuda.textContent = texto;
    const antes = completar.getAttribute('aria-disabled') === 'true';
    if (listo) completar.removeAttribute('aria-disabled');
    else completar.setAttribute('aria-disabled', 'true');
    if (antes && listo) {
      anunciar(anuncio, tx('clase.videoListoAnuncio'));
      errorCompletar.hidden = true;
    }
  }

  /** Lo visto que aún no llegó al servidor (para enviarlo o dejarlo en la cola sin red). */
  function tramosSinEnviar(): Tramo[] {
    const todos = [...pendientes];
    if (actual && actual[1] - actual[0] >= 0.5) todos.push([actual[0], actual[1]]);
    return todos.map(([a, b]) => [Math.round(a * 10) / 10, Math.round(b * 10) / 10]);
  }

  function vaciarTramos(): void {
    pendientes = [];
    if (actual) actual = [actual[1], actual[1]];
    segundosNuevos = 0;
  }

  async function enviarVisto(): Promise<void> {
    if (vistaPrevia || raiz.dataset.completada !== undefined || simular) return;
    if (envio) return envio;
    const tramos = tramosSinEnviar();
    if (!tramos.length || !duracion) return;
    vaciarTramos();
    envio = (async () => {
      try {
        const { respuesta, datos } = await pedirJSON<{ plausible: boolean; porcentaje: number }>('/api/video', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ clase: claseId, duracion: Math.round(duracion), tramos }),
        });
        if (!respuesta.ok) throw new Error(String(respuesta.status));
        porcentajeServidor = datos.porcentaje;
        // No plausible (más rápido que el tiempo real): se reintenta después con lo mismo.
        if (!datos.plausible) pendientes.push(...tramos);
        pintarVisto(porcentajeServidor);
      } catch {
        pendientes.push(...tramos); // sin red o fallo: se vuelve a intentar (o va con la cola)
      } finally {
        envio = null;
      }
    })();
    return envio;
  }

  function enviarAlSalir(): void {
    if (vistaPrevia || raiz.dataset.completada !== undefined || simular) return;
    const tramos = tramosSinEnviar();
    if (!tramos.length || !duracion || !navigator.sendBeacon) return;
    const cuerpo = JSON.stringify({ clase: claseId, duracion: Math.round(duracion), tramos });
    if (navigator.sendBeacon('/api/video', new Blob([cuerpo], { type: 'text/plain' }))) vaciarTramos();
  }

  interface Reproductor {
    getCurrentTime(): number;
    getDuration(): number;
    getPlayerState(): number;
  }
  interface YTGlobal {
    Player: new (id: string | HTMLElement, opciones: { events: Record<string, (e: { data: number; target: Reproductor }) => void> }) => Reproductor;
  }

  let siguiendo = false;
  function seguirVideo(): void {
    const iframe = raiz.querySelector<HTMLIFrameElement>('[data-video]');
    if (siguiendo || !iframe || vistaPrevia || raiz.dataset.completada !== undefined) return;
    siguiendo = true;
    // origin: YouTube solo habla con el origen que dice la URL (el servidor puede estar detrás de un proxy).
    const url = new URL(iframe.src);
    if (url.searchParams.get('origin') !== location.origin) {
      url.searchParams.set('origin', location.origin);
      iframe.src = url.toString();
    }
    const w = window as unknown as { YT?: YTGlobal; onYouTubeIframeAPIReady?: () => void };
    const crearReproductor = () => {
      let reloj = 0;
      let ultimoEnvio = performance.now();
      const reproductor = new w.YT!.Player(iframe, {
        events: {
          onReady: (e) => {
            const d = e.target.getDuration();
            if (d > 0) duracion = d;
          },
          // 100: no existe o es privado; 101 y 150: su autor no deja verlo fuera de YouTube.
          onError: (e) => mostrarErrorVideo([100, 101, 150].includes(e.data)),
          onStateChange: (e) => {
            const r = e.target;
            if (e.data === 1) {
              // Reproduciendo: cada 500 ms se extiende el tramo si el avance es continuo; un salto abre otro.
              if (r.getDuration() > 0) duracion = r.getDuration();
              ultimoT = r.getCurrentTime();
              actual = [ultimoT, ultimoT];
              window.clearInterval(reloj);
              reloj = window.setInterval(() => {
                const t = reproductor.getCurrentTime();
                const paso = t - (ultimoT ?? t);
                if (paso > 0 && paso <= 1.5 && actual) {
                  actual[1] = t;
                  segundosNuevos += paso;
                } else {
                  if (actual && actual[1] - actual[0] >= 0.5) pendientes.push(actual);
                  actual = [t, t];
                }
                ultimoT = t;
                if (duracion > 0 && porcentajeServidor < MINIMO) {
                  const estimado = porcentajeServidor + (segundosNuevos / duracion) * 100;
                  pintarVisto(Math.min(estimado, MINIMO - 1));
                  // Al cruzar el mínimo se confirma enseguida con el servidor (habilita el botón).
                  if (estimado >= MINIMO) {
                    ultimoEnvio = performance.now();
                    void enviarVisto();
                  }
                }
                if (performance.now() - ultimoEnvio >= 10000) {
                  ultimoEnvio = performance.now();
                  void enviarVisto();
                }
              }, 500);
            } else {
              window.clearInterval(reloj);
              if (actual && actual[1] - actual[0] >= 0.5) pendientes.push(actual);
              actual = null;
              ultimoT = null;
              if (e.data === 2 || e.data === 0) {
                ultimoEnvio = performance.now();
                void enviarVisto(); // pausa o fin
              }
            }
          },
        },
      });
    };
    if (w.YT?.Player) crearReproductor();
    else {
      const previo = w.onYouTubeIframeAPIReady;
      w.onYouTubeIframeAPIReady = () => {
        previo?.();
        crearReproductor();
      };
      const s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      s.async = true;
      document.head.append(s);
    }
    window.addEventListener('pagehide', enviarAlSalir);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') enviarAlSalir();
    });
  }

  // ─── Marcar como completada ───────────────────────────────────────
  completar?.addEventListener('click', async () => {
    if (estaOcupado(completar)) return; // ningún envío doble
    errorCompletar.hidden = true;
    if (completar.getAttribute('aria-disabled') === 'true') {
      const texto = tx('clase.videoFalta', { n: porcentajeServidor });
      mostrarError(texto);
      retroalimentar(completar, 'error', texto);
      return;
    }
    procesar(completar); // 50 ms: "Guardando…"
    const inicio = performance.now();
    let status = 0;
    let datos: { indice?: Indice; siguiente?: { id: number; codigo: string; titulo: string } | null; deshacer?: string | null; porcentaje?: number; mensaje?: string } = {};
    const video = { duracion: Math.round(duracion), tramos: tramosSinEnviar() };
    // Sin red: a la cola del dispositivo (si hay service worker), con lo visto; se envía sola al reconectar.
    if (sinRed() && !simular && (await encolarAvance(claseId, video))) {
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
        body: JSON.stringify({ clase: claseId, video: video.tramos.length ? video : undefined }),
      });
      status = r.respuesta.status;
      datos = r.datos;
    } catch (e) {
      datos.mensaje = (e as Error).message === 'sin-conexion' ? tx('clase.sinRed') : tx('clase.servidor');
    }
    await completarCarga(inicio);

    if (status === 200 && datos.indice) {
      vaciarTramos();
      const i = datos.indice;
      const fin = i.evaluacion.habilitada && !i.evaluacion.aprobada;
      retroalimentar(completar, 'exito', fin ? tx('clase.todas') : tx('clase.llevas', { n: i.porcentaje }));
      raiz.dataset.completada = '';
      pintarProgreso(i);
      pintarIndice(i); // también si antes no había cargado: llegó con la respuesta
      await esperar(ESPERA_EXITO_MS); // se alcanza a ver el verde con check
      ponerEstado(completar, 'normal');
      prepararSiguiente(i, true, datos.siguiente ?? null);
      enfocar(seguir);
      if (datos.deshacer) {
        ofrecerDeshacer({
          texto: tx('clase.completadaDeshacer'),
          token: datos.deshacer,
          textoDeshecho: tx('clase.completadaDeshecha'),
          alDeshacer: () => volverANoCompletada(),
        });
      }
      return;
    }
    if (status === 409 && typeof datos.porcentaje === 'number') {
      porcentajeServidor = datos.porcentaje;
      pintarVisto(porcentajeServidor);
    }
    if (status === 401) datos.mensaje = datos.mensaje ?? tx('clase.sesion');
    const texto = datos.mensaje ?? tx('clase.noGuardado');
    mostrarError(texto);
    retroalimentar(completar, 'error', texto);
  });

  /** La clase volvió a quedar sin completar (Deshacer o Desmarcar): botón de completar y el índice real. */
  async function volverANoCompletada(): Promise<void> {
    delete raiz.dataset.completada;
    prepararSiguiente(null, false, null);
    pintarVisto(porcentajeServidor);
    seguirVideo();
    await cargar();
    enfocar(completar);
  }

  // ─── Desmarcar (con Deshacer) ─────────────────────────────────────
  desmarcar?.addEventListener('click', async () => {
    if (estaOcupado(desmarcar)) return;
    procesar(desmarcar);
    errorCompletar.hidden = true;
    let status = 0;
    let datos: { indice?: Indice; deshacer?: string | null; mensaje?: string } = {};
    try {
      const r = await pedirJSON<typeof datos>(`/api/progreso${sufijo ? `?${sufijo}` : ''}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clase: claseId }),
      });
      status = r.respuesta.status;
      datos = r.datos;
    } catch (e) {
      datos.mensaje = (e as Error).message === 'sin-conexion' ? tx('clase.sinRed') : tx('clase.servidor');
    }
    if (status === 200 && datos.indice) {
      ponerEstado(desmarcar, 'normal');
      retroalimentar(null, 'exito-suave', tx('clase.desmarcada'));
      delete raiz.dataset.completada;
      pintarProgreso(datos.indice);
      pintarIndice(datos.indice);
      prepararSiguiente(datos.indice, false, null);
      pintarVisto(porcentajeServidor);
      seguirVideo();
      enfocar(completar);
      if (datos.deshacer) {
        ofrecerDeshacer({
          texto: tx('clase.desmarcada'),
          token: datos.deshacer,
          textoDeshecho: tx('clase.desmarcadaDeshecha'),
          alDeshacer: async () => {
            raiz.dataset.completada = '';
            await cargar();
            prepararSiguiente(ultimoIndice, true, null);
            enfocar(seguir);
          },
        });
      }
      return;
    }
    const texto = datos.mensaje ?? tx('clase.noGuardado');
    mostrarError(texto);
    retroalimentar(desmarcar, 'error', texto);
    window.setTimeout(() => ponerEstado(desmarcar, 'normal'), 1200);
  });

  // ─── PWA: avance en la cola del dispositivo ───────────────────────
  /** La clase quedó marcada en este dispositivo: etiqueta "Por enviar" y progreso local hasta sincronizar. */
  function marcarPorEnviar(): void {
    raiz.dataset.completada = '';
    porEnviar.hidden = false;
    if (desmarcar) desmarcar.hidden = true;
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
    if (i.certificado) i.certificado.completadas = Math.min(i.certificado.total, i.certificado.completadas + 1);
    ultimoIndice = i;
    pintarProgreso(i);
    pintarIndice(i);
  }

  async function revisarCola(): Promise<void> {
    if (vistaPrevia) return;
    const pendiente = (await clasesPendientes()).includes(claseId);
    if (pendiente) {
      marcarPorEnviar();
      prepararSiguiente(ultimoIndice, true, null);
    } else if (!porEnviar.hidden) {
      porEnviar.hidden = true; // ya se envió: el índice del servidor manda
      if (desmarcar) desmarcar.hidden = false;
      void cargar();
    }
  }
  document.addEventListener(EVENTO_SINCRONIZADO, () => void revisarCola());

  // ─── PWA: video sin red ───────────────────────────────────────────
  const iframe = raiz.querySelector<HTMLIFrameElement>('[data-video]');
  const videoSinRed = raiz.querySelector<HTMLElement>('[data-video-sin-red]');
  let videoFallo = false;
  function pintarVideo(): void {
    if (!iframe || !videoSinRed) return;
    const sin = sinRed();
    if (sin) videoFallo = true;
    iframe.hidden = sin;
    videoSinRed.hidden = !sin;
    // Volvió la red: el reproductor que no pudo cargar se vuelve a pedir.
    if (sin && errorVideo) errorVideo.hidden = true;
    if (!sin && videoFallo) {
      videoFallo = false;
      esperarVideo();
      iframe.src = iframe.src;
      void enviarVisto();
    }
  }

  // ─── Video: carga lenta o video no disponible ─────────────────────
  // Mientras carga, un indicador queda debajo del iframe (se ve hasta que YouTube se pinta). Si YouTube no
  // responde en 20 s, o la IFrame API avisa que el video no existe o no se puede embeber, se muestra qué pasó
  // con "Reintentar" (y "Abrir en YouTube" si el video no está disponible aquí).
  const errorVideo = raiz.querySelector<HTMLElement>('[data-video-error]');
  const reintentarVideo = raiz.querySelector<HTMLButtonElement>('[data-video-reintentar]');
  const enYoutube = raiz.querySelector<HTMLAnchorElement>('[data-video-youtube]');
  const ESPERA_VIDEO_MS = 20000;
  let videoCargado = false;
  let esperaVideo = 0;
  function esperarVideo(): void {
    videoCargado = false;
    window.clearTimeout(esperaVideo);
    esperaVideo = window.setTimeout(() => {
      if (!videoCargado) mostrarErrorVideo(false);
    }, ESPERA_VIDEO_MS);
  }
  function videoListo(): void {
    if (videoCargado) return;
    videoCargado = true;
    window.clearTimeout(esperaVideo);
    if (!errorVideo || errorVideo.hidden) return;
    if (reintentarVideo && estaOcupado(reintentarVideo)) {
      retroalimentar(reintentarVideo, 'exito', tx('clase.videoListo'));
      window.setTimeout(() => {
        ponerEstado(reintentarVideo, 'normal');
        errorVideo.hidden = true;
      }, ESPERA_EXITO_MS);
    } else errorVideo.hidden = true;
  }
  function mostrarErrorVideo(noDisponible: boolean): void {
    if (!errorVideo || sinRed()) return;
    window.clearTimeout(esperaVideo);
    const texto = tx(noDisponible ? 'clase.videoNoDisponible' : 'clase.videoErrorTexto');
    $<HTMLElement>('[data-video-error-texto]', errorVideo).textContent = texto;
    if (enYoutube) enYoutube.hidden = !noDisponible;
    errorVideo.hidden = false;
    if (reintentarVideo && estaOcupado(reintentarVideo)) {
      retroalimentar(reintentarVideo, 'error', texto);
      window.setTimeout(() => ponerEstado(reintentarVideo, 'normal'), 1500);
    }
  }
  iframe?.addEventListener('load', () => {
    if (!sinRed()) videoListo();
  });
  reintentarVideo?.addEventListener('click', () => {
    if (!iframe || estaOcupado(reintentarVideo)) return;
    procesar(reintentarVideo);
    esperarVideo();
    iframe.src = iframe.src;
  });
  if (iframe && !sinRed()) {
    // El iframe pudo terminar de cargar antes que este script (el navegador lo deja en Resource Timing).
    const cargoAntes = performance
      .getEntriesByType('resource')
      .some((e) => (e as PerformanceResourceTiming).initiatorType === 'iframe' && e.name.includes('/embed/'));
    if (cargoAntes) videoCargado = true;
    else esperarVideo();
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
  if (!sinRed()) seguirVideo();
  else window.addEventListener('online', () => seguirVideo(), { once: true });
  void cargar()
    .then((ok) => {
      if (ok) anunciar(anuncio, tx('clase.indiceListo'));
    })
    .finally(() => void revisarCola());
}
