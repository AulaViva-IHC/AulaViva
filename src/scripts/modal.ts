// Modales <dialog> de Modal.astro. showModal() ya atrapa el foco y cierra con Esc;
// aquí se recuerda qué control lo abrió para devolverle el foco al cerrar (WCAG 2.4.3).
// Un botón con data-cerrar-modal dentro del diálogo lo cierra.
// Cerrar con Esc o con clic en el fondo suena con la firma de Cancelación (Act. 14).
//
// Act. 23 · Salida del modal (Motion Spec de la Act. 22): toda forma de cerrar pasa por
// cerrarConSalida(): el diálogo baja 8 px y se desvanece en 150 ms con la curva de salida
// (atributo data-saliendo, ver Modal.astro) y recién después se llama a close().
// Con prefers-reduced-motion o alto contraste solo se desvanece (sin moverse).
// cerrarModal() devuelve una promesa: quien mueva el foco después debe esperarla (await),
// porque mientras el diálogo sigue abierto el resto de la página está inerte.
import { retroalimentar } from './multimodal';
import { tx } from './textos';

const origen = new WeakMap<HTMLDialogElement, HTMLElement | null>();
const saliendo = new WeakMap<HTMLDialogElement, Promise<void>>();

/** Lo que dura la salida (150 ms) más un margen por si el navegador no avisa del fin de la animación. */
const SALIDA_MS = 150;
const MARGEN_MS = 60;

export function abrirModal(id: string, foco?: HTMLElement | null): HTMLDialogElement | null {
  const dialogo = document.getElementById(id) as HTMLDialogElement | null;
  if (!dialogo || dialogo.open) return dialogo;
  origen.set(dialogo, document.activeElement as HTMLElement | null);
  dialogo.showModal();
  (foco ?? dialogo.querySelector<HTMLElement>('[autofocus], button, a[href], input'))?.focus();
  return dialogo;
}

/** Cierra con la animación de salida; si ya está saliendo, devuelve la misma espera. */
function cerrarConSalida(dialogo: HTMLDialogElement): Promise<void> {
  if (!dialogo.open) return Promise.resolve();
  const enCurso = saliendo.get(dialogo);
  if (enCurso) return enCurso;
  const promesa = new Promise<void>((resolver) => {
    let hecho = false;
    const terminar = () => {
      if (hecho) return;
      hecho = true;
      dialogo.removeEventListener('animationend', alTerminar);
      dialogo.close(); // el evento "close" quita data-saliendo y devuelve el foco
      resolver();
    };
    const alTerminar = (e: AnimationEvent) => {
      if (e.target === dialogo) terminar();
    };
    dialogo.addEventListener('animationend', alTerminar);
    window.setTimeout(terminar, SALIDA_MS + MARGEN_MS);
    dialogo.dataset.saliendo = '';
  });
  saliendo.set(dialogo, promesa);
  return promesa;
}

export function cerrarModal(id: string): Promise<void> {
  const dialogo = document.getElementById(id) as HTMLDialogElement | null;
  return dialogo ? cerrarConSalida(dialogo) : Promise.resolve();
}

let iniciado = false;

export function iniciarModales(): void {
  if (iniciado) return;
  iniciado = true;
  document.addEventListener('click', (e) => {
    const boton = (e.target as Element).closest<HTMLElement>('[data-cerrar-modal]');
    const dialogo = boton?.closest<HTMLDialogElement>('dialog');
    if (dialogo) void cerrarConSalida(dialogo);
  });
  for (const dialogo of document.querySelectorAll<HTMLDialogElement>('dialog[data-modal]')) {
    dialogo.addEventListener('close', () => {
      delete dialogo.dataset.saliendo;
      saliendo.delete(dialogo);
      // El foco vuelve al control que lo abrió, salvo que otro script ya lo haya llevado a otra parte.
      const activo = document.activeElement;
      const sinDueno = !activo || activo === document.body || dialogo.contains(activo);
      const anterior = origen.get(dialogo);
      if (sinDueno && anterior?.isConnected) anterior.focus();
    });
    // Clic en el fondo oscuro: cierra (salvo mientras se envía algo).
    dialogo.addEventListener('click', (e) => {
      if (e.target !== dialogo || saliendo.has(dialogo)) return;
      if (dialogo.querySelector('[data-estado="cargando"], [data-estado="exito"]')) return;
      void cerrarConSalida(dialogo);
      retroalimentar(null, 'cancelacion', tx('comun.ventanaCerrada'));
    });
    // Esc tampoco cierra mientras se envía (ningún envío queda a medias sin aviso).
    // Si se puede cerrar, se frena el cierre de golpe del navegador y se cierra con la salida.
    dialogo.addEventListener('cancel', (e) => {
      e.preventDefault();
      if (saliendo.has(dialogo) || dialogo.querySelector('[data-estado="cargando"], [data-estado="exito"]')) return;
      void cerrarConSalida(dialogo);
      retroalimentar(null, 'cancelacion', tx('comun.ventanaCerrada'));
    });
  }
}
