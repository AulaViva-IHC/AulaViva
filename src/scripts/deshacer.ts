// "Deshacer" de 8 s (heurística de Nielsen: control y libertad del usuario). Componente: AvisoDeshacer.astro.
//   ofrecerDeshacer({ texto, token, alDeshacer, textoDeshecho }) → muestra el aviso; si la persona pulsa
//   "Deshacer" (o Ctrl+Z fuera de un campo de texto, ver atajos.ts) se llama a POST /api/deshacer con el token y,
//   si el servidor revirtió la acción, a alDeshacer() para repintar la pantalla.
// Firmas (§5.9): deshacer = Cancelación (soplido + [90] + polite); vencido o fallo = Error con el mensaje.
// La barra se vacía en 8 s; con el puntero o el foco encima se detiene (WCAG 2.2.1) y se reanuda al salir.
import { estaOcupado, ponerEstado } from './boton';
import { procesar, retroalimentar } from './multimodal';
import { pedirJSON } from './util';
import { tx } from './textos';

const DURACION_MS = 8000;

interface Oferta {
  texto: string;
  token: string;
  /** Lo que la pantalla hace cuando el servidor ya revirtió la acción. */
  alDeshacer: (datos: Record<string, unknown>) => void | Promise<void>;
  /** Lo que se anuncia al deshacer ("Clase desmarcada otra vez", …). */
  textoDeshecho: string;
}

let actual: Oferta | null = null;
let restante = DURACION_MS;
let desde = 0;
let reloj = 0;

const caja = () => document.querySelector<HTMLElement>('[data-aviso-deshacer]');

function pintarBarra(animar: boolean): void {
  const barra = caja()?.querySelector<HTMLElement>('[data-deshacer-barra]');
  if (!barra) return;
  barra.style.transition = 'none';
  barra.style.transform = `scaleX(${restante / DURACION_MS})`;
  if (!animar || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  void barra.offsetWidth;
  barra.style.transition = `transform ${restante}ms linear`;
  barra.style.transform = 'scaleX(0)';
}

function correr(): void {
  window.clearTimeout(reloj);
  desde = performance.now();
  reloj = window.setTimeout(() => ocultar(), restante);
  pintarBarra(true);
}

function pausar(): void {
  if (!actual || !reloj) return;
  window.clearTimeout(reloj);
  reloj = 0;
  restante = Math.max(500, restante - (performance.now() - desde));
  pintarBarra(false);
}

function ocultar(): void {
  window.clearTimeout(reloj);
  reloj = 0;
  actual = null;
  const c = caja();
  if (c) c.hidden = true;
}

/** ¿Hay algo que deshacer ahora mismo? (Ctrl+Z lo usa para decidir si actúa). */
export function hayDeshacer(): boolean {
  return actual !== null;
}

export function ofrecerDeshacer(oferta: Oferta): void {
  const c = caja();
  if (!c) return;
  actual = oferta;
  restante = DURACION_MS;
  c.querySelector<HTMLElement>('[data-deshacer-texto]')!.textContent = oferta.texto;
  const boton = c.querySelector<HTMLButtonElement>('[data-deshacer-boton]')!;
  ponerEstado(boton, 'normal');
  c.hidden = false;
  const vivo = c.querySelector<HTMLElement>('[data-deshacer-vivo]')!;
  vivo.textContent = '';
  window.setTimeout(() => (vivo.textContent = `${oferta.texto}. ${tx('deshacer.anuncio')}`), 30);
  correr();
}

/** Deshace la última acción (botón o Ctrl+Z). */
export async function deshacerUltimo(): Promise<void> {
  const c = caja();
  const oferta = actual;
  if (!c || !oferta) return;
  const boton = c.querySelector<HTMLButtonElement>('[data-deshacer-boton]')!;
  if (estaOcupado(boton)) return;
  pausar();
  procesar(boton);
  let ok = false;
  let datos: { datos?: Record<string, unknown>; mensaje?: string } = {};
  try {
    const r = await pedirJSON<typeof datos>('/api/deshacer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: oferta.token }),
    });
    ok = r.respuesta.ok;
    datos = r.datos;
  } catch {
    datos.mensaje = tx('deshacer.fallo');
  }
  if (!ok) {
    retroalimentar(boton, 'error', datos.mensaje ?? tx('deshacer.vencido'));
    window.setTimeout(ocultar, 1500);
    return;
  }
  ponerEstado(boton, 'normal');
  ocultar();
  await oferta.alDeshacer(datos.datos ?? {});
  retroalimentar(null, 'cancelacion', oferta.textoDeshecho);
}

let iniciado = false;
export function iniciarDeshacer(): void {
  if (iniciado) return;
  iniciado = true;
  const c = caja();
  if (!c) return;
  c.querySelector('[data-deshacer-boton]')?.addEventListener('click', () => void deshacerUltimo());
  c.querySelector('[data-deshacer-cerrar]')?.addEventListener('click', () => {
    ocultar();
    retroalimentar(null, 'cancelacion', tx('deshacer.cerrado'));
  });
  c.addEventListener('pointerenter', pausar);
  c.addEventListener('pointerleave', () => actual && !reloj && correr());
  c.addEventListener('focusin', pausar);
  c.addEventListener('focusout', (e) => {
    if (actual && !reloj && !c.contains(e.relatedTarget as Node | null)) correr();
  });
}
