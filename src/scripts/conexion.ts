// Act. 24 · Aviso global de conexión (lo carga AvisoConexion.astro en todos los layouts).
//
// Escucha online/offline:
//   - al perder la red: aviso visible (sticky arriba) + firma de Error + anuncio assertive, con lo pendiente;
//   - al volver la red: "Conexión recuperada" (firma de Éxito + polite). Se recargan solas las listas y datos
//     que fallaron (EstadoError / EstadoParcial visibles y pendientes marcados `automatico`); las acciones que no
//     se pueden deshacer (enviar evaluación, emitir certificado, publicar curso, anular, deshabilitar…) NUNCA se
//     reenvían solas: esperan a que la persona pulse "Reintentar lo pendiente" o el botón de esa acción.
//     El aviso se oculta solo (con pausa mientras tenga el puntero o el foco encima, WCAG 2.2.1).
//
// API para los scripts de cada pantalla:
//   registrarPendiente({ id, texto, reintentar, automatico? })  → una acción que falló por falta de red
//   quitarPendiente(id)                                         → ya salió bien (o se descartó)
//   sinRed()                                                    → navigator.onLine === false
//   envioExitoso(form)                                          → borra lo conservado de ese formulario
//
// PWA: cuando el service worker envía la cola de avance (scripts/pwa.ts → evento pwa:sincronizado), el aviso dice
// "Conexión restablecida" + "N avances sincronizados" (polite).
//
// Formularios con data-conservar: mientras no hay red (o justo antes de recargar por un cambio de idioma), sus campos se copian a sessionStorage y se restauran
// al volver a la página (p. ej. si la persona tocó un enlace sin red). Nunca se guardan contraseñas, códigos
// de confirmación (data-no-conservar / autocomplete="one-time-code") ni archivos. Se borran al enviar con éxito.
import { EVENTO_IDIOMA } from './idioma';
import { retroalimentar } from './multimodal';
import { simulacion } from './util';
import { tx } from './textos';
import { EVENTO_SINCRONIZADO, type DetalleSincronizado } from './pwa';

export interface Pendiente {
  id: string;
  /** Qué quedó pendiente, en pocas palabras: "Publicar el curso". */
  texto: string;
  /** Vuelve a intentar la acción. Debe llamar a quitarPendiente(id) cuando salga bien. */
  reintentar: () => unknown;
  /** true solo para recargar datos (seguro de repetir); se reintenta solo al volver la red. */
  automatico?: boolean;
}

const pendientes = new Map<string, Pendiente>();
const aviso = document.querySelector<HTMLElement>('[data-conexion]');
const OCULTAR_MS = 6000;
const OCULTAR_CON_PENDIENTES_MS = 12000;
const SALIDA_MS = 200;

export const sinRed = (): boolean => !navigator.onLine;

// ─── Textos (los pinta el servidor ya traducidos; idioma.ts los cambia en vivo) ──────────
function texto(clave: string, n?: number): string {
  const el = aviso?.querySelector<HTMLElement>(`[data-conexion-texto="${clave}"]`);
  const base = el?.textContent?.trim() ?? '';
  return n === undefined ? base : base.replace('{n}', String(n));
}

// ─── Pintar el aviso ────────────────────────────────────────────────
let temporizador = 0;
let restante = 0;
let inicioCuenta = 0;
let pausado = false;

function lista(): string {
  return [...pendientes.values()].map((p) => p.texto).join(' · ');
}

function pintar(estado: 'sin-red' | 'recuperada'): void {
  if (!aviso) return;
  const manuales = [...pendientes.values()].filter((p) => !p.automatico);
  aviso.dataset.estado = estado;
  const titulo = aviso.querySelector<HTMLElement>('[data-conexion-titulo]')!;
  const detalle = aviso.querySelector<HTMLElement>('[data-conexion-detalle]')!;
  const pendienteEl = aviso.querySelector<HTMLElement>('[data-conexion-pendiente]')!;
  const boton = aviso.querySelector<HTMLButtonElement>('[data-conexion-reintentar]')!;

  if (estado === 'sin-red') {
    titulo.textContent = texto('sinRedTitulo');
    detalle.textContent = texto('sinRedTexto');
    boton.hidden = true;
  } else {
    titulo.textContent = texto('recuperadaTitulo');
    detalle.textContent = manuales.length ? texto('recuperadaPendientes') : texto('recuperadaTexto');
    boton.hidden = manuales.length === 0;
    const etiqueta = boton.querySelector<HTMLElement>('[data-conexion-reintentar-texto]')!;
    etiqueta.textContent = texto('reintentarPendiente', manuales.length);
  }
  pendienteEl.textContent = pendientes.size ? `${texto('pendientes')} ${lista()}` : '';
  pendienteEl.hidden = pendientes.size === 0;
}

function mostrar(): void {
  if (!aviso) return;
  window.clearTimeout(temporizador);
  aviso.classList.remove('conexion--sale');
  aviso.hidden = false;
}

function ocultar(): void {
  if (!aviso || aviso.hidden) return;
  window.clearTimeout(temporizador);
  aviso.classList.add('conexion--sale');
  window.setTimeout(() => {
    if (aviso.dataset.estado === 'recuperada' && aviso.classList.contains('conexion--sale')) {
      aviso.hidden = true;
      aviso.classList.remove('conexion--sale');
    }
  }, SALIDA_MS);
}

/** Cuenta atrás para ocultarse; se pausa con el puntero o el foco dentro (WCAG 2.2.1). */
function programarOcultar(ms: number): void {
  window.clearTimeout(temporizador);
  restante = ms;
  if (pausado) return;
  inicioCuenta = performance.now();
  temporizador = window.setTimeout(ocultar, ms);
}
function pausar(): void {
  if (pausado) return;
  pausado = true;
  if (aviso?.dataset.estado !== 'recuperada') return;
  window.clearTimeout(temporizador);
  restante = Math.max(1500, restante - (performance.now() - inicioCuenta));
}
function reanudar(): void {
  if (!pausado) return;
  if (aviso?.matches(':hover') || aviso?.contains(document.activeElement)) return;
  pausado = false;
  if (aviso?.dataset.estado === 'recuperada' && !aviso.hidden) programarOcultar(restante);
}

// ─── Eventos de red ─────────────────────────────────────────────────
function alPerderRed(): void {
  conservarFormularios();
  pintar('sin-red');
  mostrar();
  const resumen = pendientes.size ? ` ${texto('pendientes')} ${lista()}.` : '';
  retroalimentar(null, 'error', `${texto('sinRedTitulo')}. ${texto('sinRedTexto')}${resumen}`);
}

function alVolverRed(): void {
  // Solo lo que es seguro repetir: recargar datos. Nada que no se pueda deshacer.
  for (const p of [...pendientes.values()]) if (p.automatico) ejecutar(p);
  if (!simulacion()) recargarDatosVisibles();
  const manuales = [...pendientes.values()].filter((p) => !p.automatico);
  pintar('recuperada');
  mostrar();
  retroalimentar(
    null,
    'exito',
    `${texto('recuperadaTitulo')}. ${manuales.length ? texto('recuperadaPendientes') : texto('recuperadaTexto')}`,
  );
  programarOcultar(manuales.length ? OCULTAR_CON_PENDIENTES_MS : OCULTAR_MS);
}

function ejecutar(p: Pendiente): void {
  try {
    void Promise.resolve(p.reintentar()).catch(() => undefined);
  } catch {
    /* la pantalla ya muestra su propio error */
  }
}

/** EstadoError / EstadoParcial visibles = cargas de datos que fallaron: se vuelven a pedir solas. */
function recargarDatosVisibles(): void {
  const botones = document.querySelectorAll<HTMLElement>(
    '.error [data-accion="reintentar"], .parcial [data-accion="reconectar"]',
  );
  for (const b of botones) {
    if (b.offsetParent !== null && !b.closest('[hidden]') && b.getAttribute('aria-disabled') !== 'true') b.click();
  }
}

// ─── API pública ────────────────────────────────────────────────────
export function registrarPendiente(p: Pendiente): void {
  pendientes.set(p.id, p);
  if (!aviso) return;
  if (sinRed()) {
    pintar('sin-red');
    mostrar();
  } else if (!aviso.hidden) {
    pintar(aviso.dataset.estado === 'sin-red' ? 'sin-red' : 'recuperada');
  }
}

export function quitarPendiente(id: string): void {
  if (!pendientes.delete(id) || !aviso || aviso.hidden) return;
  pintar(aviso.dataset.estado === 'sin-red' ? 'sin-red' : 'recuperada');
}

/**
 * Una acción falló por falta de red: el botón da la firma de Error con un mensaje que dice qué pasó,
 * por qué importa y qué hacer, y la acción queda en la lista de pendientes del aviso global.
 * Mismo comportamiento en login, registro, verificar, crear curso, evaluación, resultado y admin.
 */
export function accionSinRed(boton: HTMLElement | null, p: Pendiente): void {
  registrarPendiente(p);
  const cuando = p.automatico ? tx('comun.sinRedAutomatico') : tx('comun.sinRedManual');
  retroalimentar(boton, 'error', tx('comun.sinRedPendiente', { accion: p.texto, cuando }));
}

/** Muestra el aviso "Sin conexión" aunque haya red (solo para los estados forzados de /estados). */
export function avisarSinRed(): void {
  pintar('sin-red');
  mostrar();
}

// ─── Conservar formularios a medio llenar ───────────────────────────
const PREFIJO = 'aulaviva:conservar:';
const claveDe = (form: HTMLFormElement) =>
  `${PREFIJO}${location.pathname}:${form.dataset.conservar || form.getAttribute('aria-label') || 'form'}`;

type Campo = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
const nombreDe = (c: Campo) => c.name || c.id;
// Contraseñas y códigos de confirmación nunca se guardan (aunque "mostrar contraseña" cambie el type a text).
const SECRETO = /password|contrase|clave|confirma/i;

function camposConservables(form: HTMLFormElement): Campo[] {
  return [...form.querySelectorAll<Campo>('input, textarea, select')].filter((c) => {
    if (!nombreDe(c) || c.disabled || c.closest('[data-no-conservar]')) return false;
    const auto = (c.getAttribute('autocomplete') ?? '').toLowerCase();
    if (/password|one-time-code/.test(auto) || SECRETO.test(nombreDe(c))) return false;
    if (c instanceof HTMLInputElement && ['password', 'file', 'hidden', 'submit', 'button'].includes(c.type)) return false;
    return true;
  });
}

function conservar(form: HTMLFormElement): void {
  if (simulacion()) return;
  const datos: Record<string, string | boolean> = {};
  for (const c of camposConservables(form)) {
    if (c instanceof HTMLInputElement && (c.type === 'checkbox' || c.type === 'radio')) {
      if (c.type === 'checkbox') datos[nombreDe(c)] = c.checked;
      else if (c.checked) datos[nombreDe(c)] = c.value;
    } else datos[nombreDe(c)] = c.value;
  }
  try {
    sessionStorage.setItem(claveDe(form), JSON.stringify(datos));
  } catch {
    /* sin almacenamiento: el formulario sigue en pantalla */
  }
}

function conservarFormularios(): void {
  for (const form of document.querySelectorAll<HTMLFormElement>('form[data-conservar]')) conservar(form);
}

function restaurar(form: HTMLFormElement): void {
  let datos: Record<string, string | boolean> | null = null;
  try {
    datos = JSON.parse(sessionStorage.getItem(claveDe(form)) ?? 'null');
  } catch {
    datos = null;
  }
  if (!datos) return;
  for (const c of camposConservables(form)) {
    if (!(nombreDe(c) in datos)) continue;
    const valor = datos[nombreDe(c)]!;
    if (c instanceof HTMLInputElement && c.type === 'checkbox') c.checked = valor === true;
    else if (c instanceof HTMLInputElement && c.type === 'radio') c.checked = c.value === valor;
    else if (!c.value) c.value = String(valor);
    else continue;
    c.dispatchEvent(new Event('input', { bubbles: true }));
    c.dispatchEvent(new Event('change', { bubbles: true }));
  }
}

/** El envío salió bien: lo conservado de este formulario ya no hace falta. */
export function envioExitoso(form: HTMLFormElement | null | undefined): void {
  if (!form) return;
  try {
    sessionStorage.removeItem(claveDe(form));
  } catch {
    /* sin almacenamiento */
  }
}

// ─── PWA: la cola de avance se envió ────────────────────────────────
function alSincronizar(e: Event): void {
  const { enviados } = (e as CustomEvent<DetalleSincronizado>).detail;
  if (!aviso || enviados <= 0 || sinRed()) return;
  const manuales = [...pendientes.values()].filter((p) => !p.automatico);
  pintar('recuperada');
  const hecho = enviados === 1 ? tx('pwa.sincronizadoUno') : tx('pwa.sincronizados', { n: enviados });
  aviso.querySelector<HTMLElement>('[data-conexion-detalle]')!.textContent = manuales.length
    ? `${hecho} ${texto('recuperadaPendientes')}`
    : hecho;
  mostrar();
  retroalimentar(null, 'exito', `${texto('recuperadaTitulo')}, ${hecho}`);
  programarOcultar(manuales.length ? OCULTAR_CON_PENDIENTES_MS : OCULTAR_MS);
}

// ─── Inicio ─────────────────────────────────────────────────────────
// Un solo arranque por documento aunque varios scripts importen este módulo.
if (aviso && !aviso.dataset.listo) {
  aviso.dataset.listo = '1';
  window.addEventListener('offline', alPerderRed);
  window.addEventListener('online', alVolverRed);
  document.addEventListener(EVENTO_SINCRONIZADO, alSincronizar);
  // Cambio de idioma con el aviso a la vista: idioma.ts ya tradujo los textos ocultos; se vuelve a pintar.
  document.addEventListener(EVENTO_IDIOMA, () => {
    if (!aviso.hidden) pintar(aviso.dataset.estado === 'sin-red' ? 'sin-red' : 'recuperada');
  });
  aviso.addEventListener('pointerenter', pausar);
  aviso.addEventListener('pointerleave', reanudar);
  aviso.addEventListener('focusin', pausar);
  aviso.addEventListener('focusout', () => window.setTimeout(reanudar, 0));
  aviso.querySelector<HTMLElement>('[data-conexion-reintentar]')?.addEventListener('click', () => {
    // La persona lo pidió: ahora sí se reintenta lo que no se puede deshacer.
    for (const p of [...pendientes.values()]) ejecutar(p);
    ocultar();
  });

  // Cambio de idioma (idioma.ts recarga la página): se conserva lo escrito aunque haya red.
  // Mismo nombre que EVENTO_ANTES_DE_RECARGAR de idioma.ts (no se importa para no crear un ciclo).
  document.addEventListener('aulaviva:antes-de-recargar', conservarFormularios);

  for (const form of document.querySelectorAll<HTMLFormElement>('form[data-conservar]')) {
    restaurar(form);
    form.addEventListener('input', () => {
      if (sinRed()) conservar(form);
    });
    form.addEventListener('change', () => {
      if (sinRed()) conservar(form);
    });
  }

  if (sinRed()) {
    // La página cargó desde la caché sin red: avisar sin sonido (no hubo gesto).
    pintar('sin-red');
    mostrar();
  }
}
