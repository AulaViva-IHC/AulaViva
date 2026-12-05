// Filtro de caracteres al escribir y al pegar (heurística de Nielsen: prevención de errores, §5.3).
//   data-solo="letras"  → nombres: letras (con tildes y ñ), espacios, apóstrofo y guion (SOLO_LETRAS de
//                         lib/validacion.ts, la misma regla que revisa el servidor en validarNombre).
//   data-solo="numeros" → solo dígitos 0–9 (el campo es type="text" inputmode="numeric" pattern="[0-9]*";
//                         el servidor ya exige /^\d+$/ en validacion-curso.ts).
// Lo que no vale no entra: al teclear se bloquea (beforeinput) y al pegar o soltar se quita, y junto al campo
// aparece qué pasó (aria-invalid + el mensaje de <Campo>, que ya está en aria-describedby y se anuncia).
// El mensaje se borra al escribir algo válido; la validación de "salir del campo" de cada pantalla sigue igual.
// Una escucha global (en Publico.astro): sirve para todos los campos, actuales y futuros.
import { limpiarError, mostrarError } from './campo';
import { CARACTER_LETRA } from '../lib/validacion';
import { tx } from './textos';

type Tipo = 'letras' | 'numeros';
const VALE: Record<Tipo, (c: string) => boolean> = {
  letras: (c) => CARACTER_LETRA.test(c) || c === ' ',
  numeros: (c) => c >= '0' && c <= '9',
};
const MENSAJE: Record<Tipo, string> = { letras: 'validacion.soloLetras', numeros: 'validacion.soloNumeros' };

/** Marcamos qué error puso este filtro, para borrarlo solo a él (no los de la validación de cada pantalla). */
const PROPIO = 'filtro';

function tipoDe(el: EventTarget | null): { input: HTMLInputElement | HTMLTextAreaElement; tipo: Tipo } | null {
  if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) return null;
  const tipo = el.dataset.solo;
  return tipo === 'letras' || tipo === 'numeros' ? { input: el, tipo } : null;
}

const filtrar = (texto: string, tipo: Tipo) => [...texto].filter(VALE[tipo]).join('');

function avisar(input: HTMLInputElement | HTMLTextAreaElement, tipo: Tipo): void {
  mostrarError(input, tx(MENSAJE[tipo]), { sacudir: true });
  input.dataset.errorDe = PROPIO;
}

function quitarAviso(input: HTMLInputElement | HTMLTextAreaElement): void {
  if (input.dataset.errorDe !== PROPIO) return;
  limpiarError(input);
  delete input.dataset.errorDe;
}

let iniciado = false;
export function iniciarValidacionCampos(): void {
  if (iniciado) return;
  iniciado = true;

  document.addEventListener('beforeinput', (e) => {
    const hallado = tipoDe(e.target);
    if (!hallado || !e.data) return;
    const { input, tipo } = hallado;
    if (e.inputType !== 'insertText' && e.inputType !== 'insertCompositionText' && e.inputType !== 'insertReplacementText') return;
    if ([...e.data].every(VALE[tipo])) {
      quitarAviso(input);
      return;
    }
    e.preventDefault();
    avisar(input, tipo);
  });

  // Pegar o soltar: entra solo la parte válida (p. ej. "  14 puntos" → "14").
  const insertar = (input: HTMLInputElement | HTMLTextAreaElement, tipo: Tipo, texto: string) => {
    const limpio = filtrar(texto, tipo);
    if (limpio === texto) return false;
    const inicio = input.selectionStart ?? input.value.length;
    const fin = input.selectionEnd ?? inicio;
    const max = input.maxLength > 0 ? input.maxLength : Infinity;
    const nuevo = (input.value.slice(0, inicio) + limpio + input.value.slice(fin)).slice(0, max);
    input.value = nuevo;
    const pos = Math.min(inicio + limpio.length, nuevo.length);
    input.setSelectionRange(pos, pos);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    avisar(input, tipo);
    return true;
  };
  document.addEventListener('paste', (e) => {
    const hallado = tipoDe(e.target);
    const texto = e.clipboardData?.getData('text') ?? '';
    if (hallado && insertar(hallado.input, hallado.tipo, texto)) e.preventDefault();
  });
  document.addEventListener('drop', (e) => {
    const hallado = tipoDe(e.target);
    const texto = e.dataTransfer?.getData('text') ?? '';
    if (hallado && insertar(hallado.input, hallado.tipo, texto)) e.preventDefault();
  });
  // Autocompletar del navegador u otros cambios sin beforeinput: se limpia lo que no vale.
  document.addEventListener('input', (e) => {
    const hallado = tipoDe(e.target);
    if (!hallado) return;
    const { input, tipo } = hallado;
    const limpio = filtrar(input.value, tipo);
    if (limpio !== input.value) {
      input.value = limpio;
      avisar(input, tipo);
    }
  });
}
