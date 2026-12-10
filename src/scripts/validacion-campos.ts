// Filtro de caracteres al escribir y al pegar (heurística de Nielsen: prevención de errores, §5.3).
//   data-solo="letras"  → nombres: letras (con tildes y ñ), espacios, apóstrofo y guion (SOLO_LETRAS de
//                         lib/validacion.ts, la misma regla que revisa el servidor en validarNombre).
//   data-solo="numeros" → solo dígitos 0–9 (el campo es type="text" inputmode="numeric" pattern="[0-9]*";
//                         el servidor ya exige /^\d+$/ en validacion-curso.ts).
// Lo que no vale no entra y lo escrito nunca se transforma: al teclear se bloquea (beforeinput) y al pegar o
// soltar un texto con caracteres no válidos no se pega nada (p. ej. "2,5" no se vuelve "25"). Junto al campo
// aparece qué pasó (aria-invalid + el mensaje de <Campo>, que ya está en aria-describedby y se anuncia).
// data-solo-mensaje="clave.i18n" cambia ese mensaje por uno propio del campo (p. ej. las horas del curso).
// El aviso sigue a la vista hasta que la persona borra o sale del campo; la validación de cada pantalla sigue igual.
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
  mostrarError(input, tx(input.dataset.soloMensaje || MENSAJE[tipo]), { sacudir: true });
  input.dataset.errorDe = PROPIO;
  input.dataset.filtroBloqueo = '1';
}

function quitarAviso(input: HTMLInputElement | HTMLTextAreaElement): void {
  delete input.dataset.filtroBloqueo;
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
    if ([...e.data].every(VALE[tipo])) return;
    e.preventDefault();
    avisar(input, tipo);
  });

  // Pegar o soltar: si el texto trae algo que no vale, no se pega nada (no adivinamos qué quiso escribir:
  // "2,5" o "-5" no son "25" ni "5"). Se quitan solo los espacios de los bordes, que nunca cambian el valor.
  const insertar = (input: HTMLInputElement | HTMLTextAreaElement, tipo: Tipo, texto: string) => {
    const recortado = tipo === 'numeros' ? texto.trim() : texto;
    if (filtrar(recortado, tipo) !== recortado) {
      avisar(input, tipo);
      return true;
    }
    if (recortado === texto) return false;
    const inicio = input.selectionStart ?? input.value.length;
    const fin = input.selectionEnd ?? inicio;
    const max = input.maxLength > 0 ? input.maxLength : Infinity;
    const nuevo = (input.value.slice(0, inicio) + recortado + input.value.slice(fin)).slice(0, max);
    input.value = nuevo;
    const pos = Math.min(inicio + recortado.length, nuevo.length);
    input.setSelectionRange(pos, pos);
    input.dispatchEvent(new Event('input', { bubbles: true }));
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
  // Borrar quita el aviso (la persona ya está corrigiendo); salir del campo también.
  document.addEventListener('input', (e) => {
    const hallado = tipoDe(e.target);
    if (!hallado) return;
    const { input, tipo } = hallado;
    if (filtrar(input.value, tipo) !== input.value) {
      // Autocompletar del navegador u otro cambio sin beforeinput: se avisa, sin reescribir lo que hay.
      avisar(input, tipo);
      return;
    }
    if ((e as InputEvent).inputType?.startsWith('delete')) quitarAviso(input);
    else if (input.dataset.filtroBloqueo && input.getAttribute('aria-invalid') !== 'true') {
      // La validación en vivo de la pantalla lo borró, pero lo que se bloqueó sigue sin corregir
      // (p. ej. "2,5" quedó en "25"): el aviso vuelve, sin sacudir.
      mostrarError(input, tx(input.dataset.soloMensaje || MENSAJE[tipo]));
      input.dataset.errorDe = PROPIO;
    }
  });
  document.addEventListener('focusout', (e) => {
    const hallado = tipoDe(e.target);
    if (hallado && filtrar(hallado.input.value, hallado.tipo) === hallado.input.value) quitarAviso(hallado.input);
  });
}
