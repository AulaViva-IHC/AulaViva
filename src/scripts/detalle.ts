// Detalle del curso: tarjeta de inscripción del estudiante (con sesión).
//   cargando → skeleton del botón
//   no inscrito → "Inscribirme gratis" (BotonMultimodal completo: Inscribiendo… → ¡Inscrito! → primera clase)
//   inscrito → avance + "Continuar curso" a la última clase vista
//   cerrado → el curso se deshabilitó (Act. 23): "Este curso ya no acepta inscripciones" + catálogo
//   parcial → la inscripción no cargó: "No se pudo cargar esta parte" + "Reconectar"
// Act. 26: la misma inscripción se repite al final de cada pestaña (InscripcionPestana.astro, menta) con este
// mismo manejador y estados; si ya estás inscrito dice lo mismo que el "Continuar" de la tarjeta.
// Ningún envío doble: el botón queda ocupado desde que se pulsa hasta cambiar de página.
import { ponerEstado, estaOcupado, textoAbriendoSegunDestino } from './boton';
import { procesar, retroalimentar } from './multimodal';
import { $, ANCHO_MINIMO_MINIATURA, completarCarga, enfocar, ESPERA_EXITO_MS, esperar, pedirJSON, simulacion } from './util';
import { abrirModal } from './modal';
import { tx } from './textos';
import { salirDelCurso } from './salir-curso';

type ClaseBreve = { id: number; codigo: string; titulo: string };
type Estado =
  | { inscrito: false; cerrado?: boolean }
  | {
      inscrito: true;
      porcentaje: number;
      faltaEvaluacion: boolean;
      aprobado: boolean;
      continuar: ClaseBreve;
      siguiente: boolean;
      repasar: ClaseBreve | null;
      /** A dónde lleva el botón (la misma regla que Mis cursos: nunca a una clase bloqueada). */
      accion: { texto: string; href: string; tipo: 'repasar' | 'resultado' | 'modulo' | 'final' | 'clase'; paso?: string };
    };

const raiz = document.querySelector<HTMLElement>('[data-inscripcion]');
if (raiz) iniciar(raiz);

// Miniatura del primer video (la pone el servidor): si no carga o YouTube da su imagen gris de "no existe",
// se quita y queda el color de la categoría con su icono.
const miniatura = document.querySelector<HTMLImageElement>('.inscripcion [data-portada-miniatura]');
if (miniatura) {
  const revisar = () => {
    if (miniatura.naturalWidth < ANCHO_MINIMO_MINIATURA) miniatura.remove();
  };
  if (miniatura.complete) revisar();
  else {
    miniatura.addEventListener('load', revisar, { once: true });
    miniatura.addEventListener('error', () => miniatura.remove(), { once: true });
  }
}

// "Vista previa" de la primera clase (sin inscripción): el video se carga al abrir y se corta al cerrar.
const botonPrevia = document.querySelector<HTMLButtonElement>('[data-vista-previa]');
const videoPrevia = document.querySelector<HTMLIFrameElement>('[data-vista-previa-video]');
if (botonPrevia && videoPrevia) {
  botonPrevia.addEventListener('click', () => {
    videoPrevia.src = videoPrevia.dataset.src ?? '';
    abrirModal('modal-vista-previa');
  });
  videoPrevia.closest('dialog')?.addEventListener('close', () => videoPrevia.removeAttribute('src'));
}

function iniciar(raiz: HTMLElement): void {
  const slug = raiz.dataset.curso ?? '';
  const simular = simulacion();
  const sufijo = simular ? `&simular=${simular}` : '';

  const cargando = $<HTMLElement>('[data-inscripcion-cargando]', raiz);
  const nueva = $<HTMLElement>('[data-inscripcion-nueva]', raiz);
  const inscrito = $<HTMLElement>('[data-inscripcion-inscrito]', raiz);
  const cerrada = $<HTMLElement>('[data-inscripcion-cerrada]', raiz);
  const error = $<HTMLElement>('[data-inscripcion-error]', raiz);
  const reconectar = $<HTMLElement>('[data-accion="reconectar"]', error);
  const inscribirme = $<HTMLButtonElement>('[data-inscribirme]', nueva);
  const mensaje = $<HTMLElement>('[data-inscripcion-mensaje]', nueva);

  // Act. 26: la misma inscripción al final de cada pestaña (InscripcionPestana.astro), en menta. Refleja la tarjeta.
  const copias = [...document.querySelectorAll<HTMLElement>('[data-inscripcion-copia="estudiante"]')].map((caja) => ({
    caja,
    cargando: $<HTMLElement>('[data-copia="cargando"]', caja),
    nueva: $<HTMLElement>('[data-copia="nueva"]', caja),
    inscrito: $<HTMLElement>('[data-copia="inscrito"]', caja),
    boton: $<HTMLButtonElement>('[data-inscribirme-copia]', caja),
    mensaje: $<HTMLElement>('[data-copia-mensaje]', caja),
    continuar: $<HTMLAnchorElement>('[data-continuar-copia]', caja),
  }));

  function mostrar(cual: 'cargando' | 'nueva' | 'inscrito' | 'cerrada' | 'error'): void {
    cargando.hidden = cual !== 'cargando';
    cerrada.hidden = cual !== 'cerrada';
    nueva.hidden = cual !== 'nueva';
    inscrito.hidden = cual !== 'inscrito';
    error.hidden = cual !== 'error';
    // Curso cerrado o inscripción sin cargar: lo explica la tarjeta; las copias se ocultan.
    for (const c of copias) {
      c.caja.hidden = cual === 'cerrada' || cual === 'error';
      c.caja.setAttribute('aria-busy', String(cual === 'cargando'));
      c.cargando.hidden = cual !== 'cargando';
      c.nueva.hidden = cual !== 'nueva';
      c.inscrito.hidden = cual !== 'inscrito';
    }
  }

  function pintarInscrito(e: Extract<Estado, { inscrito: true }>): void {
    $<HTMLElement>('[data-inscripcion-estado]', inscrito).textContent = e.aprobado ? tx('detalle.aprobaste') : tx('detalle.yaInscrito');
    $<HTMLElement>('[data-inscripcion-porcentaje]', inscrito).textContent = tx(e.faltaEvaluacion ? 'misCursos.completadoFalta' : 'detalle.completado', { n: e.porcentaje });
    const continuar = $<HTMLAnchorElement>('[data-continuar]', inscrito);
    continuar.href = e.accion.href;
    textoAbriendoSegunDestino(continuar, tx('detalle.abriendoClase'), tx('comun.abriendoEvaluacion'), tx('comun.abriendo'));
    $<HTMLElement>('[data-continuar-texto]', inscrito).textContent =
      e.accion.tipo === 'clase' ? tx('detalle.continuar') : e.aprobado ? tx('detalle.repasar') : e.accion.texto;
    // "Última clase: 4.4 " (interfaz) + el título de la clase (contenido en español)
    const claseTitulo = document.createElement('span');
    claseTitulo.textContent = e.continuar.titulo;
    if (document.documentElement.lang !== 'es') claseTitulo.lang = 'es';
    const etiqueta = e.siguiente && !e.aprobado ? 'detalle.siguienteClase' : 'detalle.ultimaClase';
    // Si lo que sigue es una evaluación, lo mismo que el botón: "Siguiente: Evaluación del módulo 1".
    if (e.accion.paso && !e.aprobado) $<HTMLElement>('[data-continuar-clase]', inscrito).replaceChildren(tx('misCursos.siguienteEvaluacion', { evaluacion: e.accion.paso }));
    else $<HTMLElement>('[data-continuar-clase]', inscrito).replaceChildren(tx(etiqueta, { codigo: e.continuar.codigo }), claseTitulo);
    // "Repasar la clase X.Y" (secundaria): la última que abrió, cuando "Continuar" lleva a otra.
    const repasar = $<HTMLAnchorElement>('[data-repasar]', inscrito);
    repasar.hidden = !e.repasar;
    if (e.repasar) {
      repasar.href = `/clase/${e.repasar.id}`;
      $<HTMLElement>('[data-repasar-texto]', inscrito).textContent = tx('misCursos.repasarClase', { codigo: e.repasar.codigo });
    }
    // "Salir del curso" (con Deshacer): no en un curso aprobado.
    $<HTMLElement>('[data-salir-curso]', inscrito).hidden = e.aprobado;
    // Las copias de las pestañas: mismo destino, texto y "Abriendo…" que el "Continuar" de arriba, y la misma nota.
    const textoContinuar = $<HTMLElement>('[data-continuar-texto]', inscrito).textContent ?? '';
    const nota = $<HTMLElement>('[data-continuar-clase]', inscrito);
    for (const c of copias) {
      c.continuar.href = continuar.href;
      textoAbriendoSegunDestino(c.continuar, tx('detalle.abriendoClase'), tx('comun.abriendoEvaluacion'), tx('comun.abriendo'));
      $<HTMLElement>('[data-continuar-copia-texto]', c.continuar).textContent = textoContinuar;
      $<HTMLElement>('[data-copia-nota]', c.caja).replaceChildren(...[...nota.childNodes].map((n) => n.cloneNode(true)));
    }
    mostrar('inscrito');
    // Ya visible: se calcula el ancho inicial (0) y la barra crece con transición.
    const barra = $<HTMLElement>('[data-inscripcion-barra]', inscrito);
    void barra.offsetWidth;
    barra.style.width = `${e.porcentaje}%`;
  }

  async function cargar(reintento = false): Promise<boolean> {
    raiz.setAttribute('aria-busy', 'true');
    if (simular === 'cargando') return new Promise(() => {});
    const inicio = performance.now();
    try {
      const { respuesta, datos } = await pedirJSON<Estado>(`/api/inscripcion?curso=${encodeURIComponent(slug)}${sufijo}`);
      if (respuesta.status === 401) {
        window.location.assign(`/login?curso=${encodeURIComponent(slug)}`);
        return false;
      }
      if (!respuesta.ok) throw new Error('servidor');
      await completarCarga(inicio);
      if (reintento) {
        retroalimentar(reconectar, 'exito', tx('detalle.cargada'));
        await esperar(ESPERA_EXITO_MS);
        ponerEstado(reconectar, 'normal');
      }
      if (datos.inscrito) pintarInscrito(datos);
      else mostrar(datos.cerrado ? 'cerrada' : 'nueva');
      return true;
    } catch {
      await completarCarga(inicio);
      mostrar('error');
      if (reintento) retroalimentar(reconectar, 'error', tx('detalle.sigue'));
      return false;
    } finally {
      raiz.setAttribute('aria-busy', 'false');
    }
  }

  reconectar.addEventListener('click', async () => {
    if (estaOcupado(reconectar)) return;
    procesar(reconectar);
    if (await cargar(true)) {
      enfocar(!cerrada.hidden ? $<HTMLElement>('[data-inscripcion-cerrada-titulo]', cerrada) : nueva.hidden ? $<HTMLElement>('[data-continuar]', inscrito) : inscribirme);
    }
  });

  // Un solo envío aunque se pulse la tarjeta y una pestaña (Act. 26: el manejador es el mismo para todos).
  let enviando = false;
  inscribirme.addEventListener('click', () => void inscribirCon(inscribirme, mensaje, $<HTMLElement>('[data-inscripcion-mensaje-texto]', mensaje)));
  for (const c of copias) {
    c.boton.addEventListener('click', () => void inscribirCon(c.boton, c.mensaje, $<HTMLElement>('[data-copia-mensaje-texto]', c.mensaje)));
  }

  async function inscribirCon(inscribirme: HTMLButtonElement, mensaje: HTMLElement, mensajeTexto: HTMLElement): Promise<void> {
    if (enviando || estaOcupado(inscribirme)) return; // ningún envío doble
    enviando = true;
    procesar(inscribirme);
    mensaje.hidden = true;
    const inicio = performance.now();
    let datos: { destino?: string; mensaje?: string; error?: string } = {};
    let status = 0;
    try {
      const r = await pedirJSON<typeof datos>('/api/inscripcion', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ curso: slug }),
      });
      datos = r.datos;
      status = r.respuesta.status;
    } catch (e) {
      datos = {
        mensaje:
          (e as Error).message === 'sin-conexion'
            ? tx('detalle.sinRed')
            : tx('detalle.servidor'),
      };
    }
    await completarCarga(inicio);

    if (status === 401) {
      window.location.assign(`/login?curso=${encodeURIComponent(slug)}`);
      return;
    }
    if (status === 201 && datos.destino) {
      retroalimentar(inscribirme, 'exito');
      await esperar(ESPERA_EXITO_MS);
      window.location.assign(datos.destino);
      return;
    }
    if (status === 409 && datos.error === 'cerrado') {
      // Act. 23: el curso se deshabilitó mientras la página estaba abierta. Se cambia la tarjeta
      // por el aviso (qué pasó, por qué y qué hacer) y el foco va a su título.
      retroalimentar(inscribirme, 'error', datos.mensaje);
      await esperar(ESPERA_EXITO_MS);
      ponerEstado(inscribirme, 'normal');
      enviando = false;
      mostrar('cerrada');
      enfocar($<HTMLElement>('[data-inscripcion-cerrada-titulo]', cerrada));
      return;
    }
    const texto = datos.mensaje ?? tx('detalle.noPudimos');
    mensajeTexto.textContent = texto; // junto al botón que se pulsó (tarjeta o pestaña)
    mensaje.hidden = false;
    retroalimentar(inscribirme, 'error', texto);
    enviando = false;
  }

  const salir = $<HTMLButtonElement>('[data-salir-curso]', inscrito);
  salir.addEventListener('click', () => {
    void salirDelCurso(
      salir,
      slug,
      async () => {
        await cargar();
        enfocar(inscribirme);
      },
      async () => {
        await cargar();
        enfocar($<HTMLElement>('[data-continuar]', inscrito));
      },
    );
  });

  // Al volver con "Atrás" desde la clase, la tarjeta se actualiza (ya estás inscrito).
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) {
      enviando = false;
      ponerEstado(inscribirme, 'normal');
      for (const c of copias) ponerEstado(c.boton, 'normal');
      void cargar();
    }
  });

  void cargar();
}
