// Atajos de teclado globales (heurística de Nielsen: flexibilidad y eficiencia). Panel: PanelAtajos.astro.
// Reglas:
//   - Siempre con modificador (Ctrl o Alt), nunca Ctrl+Alt (= AltGr en Windows) ni Alt con flechas.
//   - Sin chocar con Chrome, Edge ni Firefox en Windows: no se usan Ctrl+S/A/C/V/P/F…, ni Alt con
//     A, B, D, E, F, H, M, S, T, V, Y (menús del navegador). Se usan Alt+C, Alt+I, Alt+P, Alt+1…4, Ctrl+/,
//     Ctrl+→/← y Ctrl+Z (solo fuera de los campos, donde el navegador no hace nada con ellos).
//   - Nunca actúan dentro de un campo de texto (ahí Ctrl+Z, Ctrl+→… son de la edición).
//   - Se detecta por e.code (posición física): en el teclado latinoamericano la "/" es Shift+7, y la del
//     teclado numérico es NumpadDivide; los tres abren el panel.
//   - Cada atajo dice lo que hizo por aria-live (polite) y, si no aplica, por qué.
// Atajos de la pantalla: los botones con data-atajo="siguiente" | "anterior" (Clase y Evaluación) reciben
// Ctrl+→ / Ctrl+←; Alt+1…4 emite el evento "atajo:opcion" (la Evaluación elige A–D); Alt+P emite
// "atajo:asistente" (el asistente se abre, salvo durante una evaluación).
import { abrirModal } from './modal';
import { retroalimentar } from './multimodal';
import { deshacerUltimo, hayDeshacer } from './deshacer';
import { tx } from './textos';

/** ¿El foco está en un lugar donde se escribe? (ahí los atajos no actúan). */
export function enCampoDeTexto(el: EventTarget | null): boolean {
  if (!(el instanceof Element)) return false;
  if (el.closest('textarea, select, [contenteditable=""], [contenteditable="true"]')) return true;
  const input = el.closest('input');
  if (!input) return false;
  return !['radio', 'checkbox', 'button', 'submit', 'reset', 'range', 'color', 'file'].includes(input.type);
}

function anunciar(texto: string): void {
  const vivo = document.querySelector<HTMLElement>('[data-vivo="polite"]');
  if (!vivo) return;
  vivo.textContent = '';
  window.setTimeout(() => (vivo.textContent = texto), 30);
}

function hayDialogoAbierto(): boolean {
  return !!document.querySelector('dialog[open]');
}

function pulsar(el: HTMLElement): void {
  retroalimentar(el, 'presionar');
  el.click();
}

/** Ctrl+→ / Ctrl+←: pulsa el botón de la pantalla que tenga ese data-atajo. */
function moverse(direccion: 'siguiente' | 'anterior'): void {
  const boton = document.querySelector<HTMLElement>(`[data-atajo="${direccion}"]`);
  if (!boton || boton.closest('[hidden]')) {
    // Oculto (p. ej. la clase aún no se completa): se dice por qué, si la pantalla lo indica.
    anunciar(boton?.dataset.atajoBloqueado || tx(direccion === 'siguiente' ? 'atajos.sinSiguiente' : 'atajos.sinAnterior'));
    return;
  }
  if (boton.getAttribute('aria-disabled') === 'true' || (boton as HTMLButtonElement).disabled) {
    anunciar(boton.dataset.atajoBloqueado || tx('atajos.noDisponible'));
    return;
  }
  pulsar(boton);
}

function irABuscar(): void {
  const campo = document.querySelector<HTMLInputElement>('#buscar');
  if (campo) {
    campo.focus();
    campo.select();
    anunciar(tx('atajos.enBuscador'));
    return;
  }
  // Sin buscador en esta pantalla: al catálogo (con sesión) o a la portada, donde se busca escribiendo.
  const conSesion = !!document.documentElement.dataset.sesion;
  window.location.href = conSesion ? '/catalogo' : '/#cursos';
}

function irAInicio(): void {
  const rol = document.documentElement.dataset.sesion;
  window.location.href = rol === 'admin' ? '/admin' : rol ? '/inicio' : '/';
}

let iniciado = false;
export function iniciarAtajos(): void {
  if (iniciado) return;
  iniciado = true;

  document.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.isComposing || e.metaKey) return;
    const ctrl = e.ctrlKey && !e.altKey;
    const alt = e.altKey && !e.ctrlKey;
    if (!ctrl && !alt) return;

    // Ctrl+/ (US), Ctrl+Shift+7 (latinoamericano) o Ctrl + "/" del teclado numérico: el panel de atajos.
    // Funciona también desde un campo de texto (no escribe nada ni choca con el navegador).
    if (ctrl && (e.code === 'Slash' || e.code === 'NumpadDivide' || (e.shiftKey && e.code === 'Digit7') || e.key === '/')) {
      e.preventDefault();
      if (e.repeat) return;
      const abierto = document.querySelector<HTMLDialogElement>('#modal-atajos');
      if (abierto?.open) return;
      if (hayDialogoAbierto()) return;
      abrirModal('modal-atajos');
      anunciar(tx('atajos.panelAbierto'));
      return;
    }

    if (enCampoDeTexto(e.target) || e.repeat) return;

    if (alt && !e.shiftKey) {
      // Dentro de un diálogo (modal, asistente) solo valen los atajos del propio diálogo.
      if (hayDialogoAbierto()) return;
      const digito = /^(?:Digit|Numpad)([1-4])$/.exec(e.code);
      if (digito) {
        e.preventDefault();
        const indice = Number(digito[1]) - 1;
        const evento = new CustomEvent('atajo:opcion', { detail: { indice }, cancelable: true });
        document.dispatchEvent(evento);
        if (!evento.defaultPrevented) anunciar(tx('atajos.soloEvaluacion'));
        return;
      }
      if (e.code === 'KeyC') {
        e.preventDefault();
        irABuscar();
        return;
      }
      if (e.code === 'KeyI') {
        e.preventDefault();
        irAInicio();
        return;
      }
      if (e.code === 'KeyP') {
        e.preventDefault();
        if (document.querySelector('[data-evaluacion]')) {
          anunciar(tx('atajos.asistenteEvaluacion'));
          return;
        }
        document.dispatchEvent(new CustomEvent('atajo:asistente'));
        return;
      }
      return;
    }

    if (ctrl && !e.shiftKey) {
      if (hayDialogoAbierto()) return;
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        moverse(e.key === 'ArrowRight' ? 'siguiente' : 'anterior');
        return;
      }
      if (e.code === 'KeyZ') {
        e.preventDefault();
        if (hayDeshacer()) void deshacerUltimo();
        else anunciar(tx('atajos.nadaQueDeshacer'));
      }
    }
  });

  // Un botón con data-abrir-atajos (en el asistente) abre el panel.
  document.addEventListener('click', (e) => {
    const boton = (e.target as Element).closest<HTMLElement>('[data-abrir-atajos]');
    if (!boton) return;
    const dialogo = boton.closest<HTMLDialogElement>('dialog');
    dialogo?.close();
    abrirModal('modal-atajos');
  });
}
