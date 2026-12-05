// Evaluación final: una pregunta a la vez, autoguardado y envío con confirmación.
//   /api/evaluacion            → preguntas e intento (si falla: error con "Reintentar")
//   /api/evaluacion/respuestas → lo ya guardado (si falla: parcial con "Reconectar"; se puede seguir respondiendo)
// Autoguardado (Act. 10): al elegir una opción → "Guardando…" (giro) → "Guardada" con check,
//   earcon y vibración suaves (§5.8, acción frecuente) y aviso al lector de pantalla.
// Envío: el modal avisa cuántas faltan; "Enviar evaluación" (BotonMultimodal completo) no se envía dos veces.
// Act. 18 · modo de una mano: atajos 1–9 y A–I (según cuántas opciones tenga la pregunta) eligen la opción
//   con el mismo autoguardado, Enter pasa a la siguiente y ← → cambian de pregunta. Solo con el foco dentro
//   de la evaluación, nunca en un campo de texto ni con Ctrl/Alt/Cmd (WCAG 2.1.4), ni con el modal abierto;
//   una tecla mantenida (repetición) no cuenta dos veces (temblor). Interruptor recordado en localStorage.
import { ponerEstado, estaOcupado } from './boton';
import { procesar, retroalimentar } from './multimodal';
import { abrirModal, cerrarModal } from './modal';
import { quitarPendiente, registrarPendiente, sinRed } from './conexion';
import { $, anunciar, completarCarga, enfocar, ESPERA_EXITO_MS, esperar, guardarLocal, leerLocal, pedirJSON, plantilla, simulacion } from './util';
import { tx } from './textos';

interface Pregunta {
  numero: number;
  enunciado: string;
  opciones: string[];
}
interface Intento {
  id: number;
  numero: number;
  intentosMax: number;
  notaMinima: number;
  curso: { id: number; slug: string; titulo: string; tituloLang?: string };
  preguntas: Pregunta[];
}
interface Resumen {
  estado: string;
  curso: { id: number; slug: string; titulo: string; tituloLang?: string } | null;
  completadas: number;
  total: number;
  intentosUsados: number;
  intentosMax: number;
  continuarClaseId: number | null;
}

/** Hasta 9 opciones con atajo: 1–9 y A–I. */
const LETRAS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'];
const MAX_ATAJOS = 9;
const CLAVE_ATAJOS = 'aulaviva:atajos';
const simular = simulacion();
const sufijo = simular ? `simular=${simular}` : '';
const conSufijo = (url: string) => (sufijo ? `${url}${url.includes('?') ? '&' : '?'}${sufijo}` : url);

const raiz = $<HTMLElement>('[data-evaluacion]');
const cursoId = Number(raiz.dataset.curso);
const contenido = $<HTMLElement>('[data-region="contenido"]', raiz);
const vacio = $<HTMLElement>('[data-region="vacio"]', raiz);
const error = $<HTMLElement>('[data-region="error"]', raiz);
const reintentar = $<HTMLElement>('[data-accion="reintentar"]', error);
const anuncio = $<HTMLElement>('[data-anuncio-evaluacion]');

const form = $<HTMLFormElement>('[data-form]', raiz);
const cargandoPregunta = $<HTMLElement>('[data-pregunta-cargando]', raiz);
const enunciado = $<HTMLElement>('[data-enunciado]', form);
const opciones = $<HTMLElement>('[data-opciones]', form);
const guardado = $<HTMLElement>('[data-guardado]', form);
const guardadoError = $<HTMLElement>('[data-guardado-error]', form);
const anterior = $<HTMLButtonElement>('[data-anterior]', form);
const siguiente = $<HTMLButtonElement>('[data-siguiente]', form);
const navegador = $<HTMLElement>('[data-navegador]', raiz);
const respuestasError = $<HTMLElement>('[data-respuestas-error]', raiz);
const reconectar = $<HTMLElement>('[data-accion="reconectar"]', respuestasError);
const abrirEnvio = $<HTMLButtonElement>('[data-abrir-envio]', raiz);
const abrirEnvioMovil = $<HTMLButtonElement>('[data-abrir-envio-movil]', raiz);
const campoOpciones = $<HTMLElement>('[data-campo-opciones]', form);
const atajosAyuda = $<HTMLElement>('[data-atajos-ayuda]', form);
const atajosInterruptor = $<HTMLButtonElement>('[data-atajos-interruptor]', form);
const enviar = $<HTMLButtonElement>('[data-enviar]');
const envioError = $<HTMLElement>('[data-envio-error]');

let intento: Intento | null = null;
let respuestas: (number | null)[] = [];
let actual = 0; // índice de la pregunta visible
/** Ya respondió o navegó: la carga de respuestas guardadas no lo cambia de pregunta. */
let interactuo = false;
/** Guardados en curso por pregunta (se esperan antes de enviar). */
const pendientes = new Map<number, Promise<boolean>>();
/** Respuesta que falló al guardarse (para "Volver a guardar"). */
let fallida: { pregunta: number; opcion: number } | null = null;

// ─── Act. 24 · Respuestas sin red ───────────────────────────────────
// Las que no llegan al servidor quedan en este dispositivo (localStorage, por intento) y se vuelven a
// guardar solas al volver la red (guardar una respuesta se puede deshacer: es seguro repetirlo).
// Enviar la evaluación, en cambio, nunca se reenvía solo.
const claveLocal = () => `aulaviva:evaluacion:${intento?.id ?? 0}`;
function respuestasLocales(): Record<string, number> {
  try {
    return JSON.parse(leerLocal(claveLocal()) ?? '{}') as Record<string, number>;
  } catch {
    return {};
  }
}
function anotarLocal(pregunta: number, opcion: number | null): void {
  const m = respuestasLocales();
  if (opcion === null) delete m[pregunta];
  else m[pregunta] = opcion;
  guardarLocal(claveLocal(), Object.keys(m).length ? JSON.stringify(m) : null);
}
/** Vuelve a guardar en el servidor lo que quedó en el dispositivo. true si ya no queda nada. */
async function sincronizarLocales(): Promise<boolean> {
  let todo = true;
  for (const [p, o] of Object.entries(respuestasLocales())) {
    if (!(await guardar(Number(p), o))) todo = false;
  }
  return todo;
}
function marcarPendienteGuardar(): void {
  const n = Object.keys(respuestasLocales()).length;
  if (!n) {
    quitarPendiente('evaluacion-guardar');
    return;
  }
  registrarPendiente({
    id: 'evaluacion-guardar',
    texto: n === 1 ? tx('evaluacion.guardarUna') : tx('evaluacion.guardarVarias', { n }),
    automatico: true,
    reintentar: () => sincronizarLocales(),
  });
}
/** Reintentar "Enviar evaluación" solo cuando la persona lo pide: con el modal abierto envía; si no, lo abre. */
function reintentarEnvio(): void {
  const modal = document.getElementById('modal-enviar') as HTMLDialogElement | null;
  if (modal?.open) enviar.click();
  else abrirModalEnvio();
}

function mostrar(region: 'contenido' | 'vacio' | 'error'): void {
  contenido.hidden = region !== 'contenido';
  vacio.hidden = region !== 'vacio';
  error.hidden = region !== 'error';
}

const respondidas = () => respuestas.filter((r) => r !== null).length;

// ─── Pintar ─────────────────────────────────────────────────────────
function pintarAvance(): void {
  const total = intento!.preguntas.length;
  $<HTMLElement>('[data-pregunta-de]').textContent = tx('evaluacion.preguntaDe', { n: actual + 1, total });
  $<HTMLElement>('[data-respondidas]').textContent = tx('evaluacion.respondidas', { n: respondidas(), total });
  const barra = $<HTMLElement>('[data-avance-barra]');
  barra.style.width = `${((actual + 1) / total) * 100}%`;
}

function pintarNavegador(): void {
  navegador.replaceChildren(
    ...intento!.preguntas.map((p, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'num';
      b.textContent = String(p.numero);
      const hecha = respuestas[i] !== null;
      if (hecha) b.dataset.respondida = '';
      if (i === actual) b.setAttribute('aria-current', 'step');
      b.setAttribute(
        'aria-label',
        tx('evaluacion.numEtiqueta', { n: p.numero, estado: hecha ? tx('evaluacion.numRespondida') : tx('evaluacion.numSinResponder') }) +
          (i === actual ? tx('evaluacion.numActual') : ''),
      );
      b.addEventListener('click', () => irA(i, true));
      return b;
    }),
  );
}

function pintarPregunta(): void {
  const p = intento!.preguntas[actual];
  enunciado.textContent = `${p.numero}. ${p.enunciado}`;
  // Preguntas y opciones son contenido de la base, en español
  if (document.documentElement.lang !== 'es') enunciado.lang = 'es';
  opciones.replaceChildren(
    ...p.opciones.map((texto, k) => {
      const label = document.createElement('label');
      label.className = 'opcion';
      const input = document.createElement('input');
      input.type = 'radio';
      input.name = `pregunta-${p.numero}`;
      input.value = String(k);
      input.checked = respuestas[actual] === k;
      const letra = document.createElement('span');
      letra.className = 'opcion__letra';
      letra.textContent = LETRAS[k];
      letra.setAttribute('aria-hidden', 'true');
      const t = document.createElement('span');
      t.className = 'opcion__texto';
      t.textContent = texto;
      if (document.documentElement.lang !== 'es') t.lang = 'es';
      const check = document.createElement('span');
      check.className = 'opcion__check';
      check.setAttribute('aria-hidden', 'true');
      check.append(plantilla('ic-check'));
      label.append(input, letra, t);
      // Número del atajo (la ayuda de arriba ya lo dice al lector de pantalla)
      if (k < MAX_ATAJOS) {
        const atajo = document.createElement('kbd');
        atajo.className = 'opcion__atajo';
        atajo.textContent = String(k + 1);
        atajo.setAttribute('aria-hidden', 'true');
        label.append(atajo);
      }
      label.append(check);
      return label;
    }),
  );
  pintarAyudaAtajos(Math.min(p.opciones.length, MAX_ATAJOS));
  guardado.replaceChildren();
  delete guardado.dataset.estado;
  guardadoError.hidden = true;
  anterior.setAttribute('aria-disabled', String(actual === 0));
  const ultima = actual === intento!.preguntas.length - 1;
  $<HTMLElement>('[data-siguiente-texto]', siguiente).textContent = ultima ? tx('evaluacion.irEnviar') : tx('evaluacion.siguiente');
  pintarAvance();
  pintarNavegador();
}

function irA(i: number, enfocarPregunta: boolean): void {
  if (!intento || i < 0 || i >= intento.preguntas.length) return;
  interactuo = true;
  actual = i;
  pintarPregunta();
  if (enfocarPregunta) enfocar(enunciado);
  anunciar(anuncio, tx(respuestas[i] !== null ? 'evaluacion.anuncioPreguntaRespondida' : 'evaluacion.anuncioPregunta', { n: i + 1, total: intento.preguntas.length }));
}

// ─── Autoguardado ───────────────────────────────────────────────────
function estadoGuardado(estado: 'guardando' | 'guardada'): void {
  guardado.dataset.estado = estado;
  if (estado === 'guardando') {
    const giro = document.createElement('span');
    giro.className = 'girador';
    guardado.replaceChildren(giro, document.createTextNode(tx('evaluacion.guardando')));
  } else {
    guardado.replaceChildren(plantilla('ic-guardada'), document.createTextNode(tx('evaluacion.guardada')));
  }
}

async function guardar(pregunta: number, opcion: number): Promise<boolean> {
  const visible = () => actual === pregunta - 1;
  if (visible()) estadoGuardado('guardando');
  const inicio = performance.now();
  let ok = false;
  let mensaje = tx('evaluacion.noGuardada');
  try {
    const { respuesta, datos } = await pedirJSON<{ mensaje?: string }>(conSufijo('/api/evaluacion/respuestas'), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ intento: intento!.id, pregunta, opcion }),
    });
    ok = respuesta.ok;
    if (!ok && datos.mensaje) mensaje = datos.mensaje;
  } catch {
    ok = false;
  }
  await completarCarga(inicio);
  if (!ok && sinRed()) {
    mensaje = tx('evaluacion.sinRedGuardada');
  }
  if (ok) {
    fallida = null;
    anotarLocal(pregunta, null);
    marcarPendienteGuardar();
    if (visible()) {
      estadoGuardado('guardada');
      guardadoError.hidden = true;
    }
    // Éxito suave (acción frecuente): earcon y vibración cortos + aviso al lector.
    retroalimentar(null, 'exito-suave', tx('evaluacion.respuestaGuardada', { letra: LETRAS[opcion], n: pregunta }));
  } else {
    fallida = { pregunta, opcion };
    anotarLocal(pregunta, opcion);
    marcarPendienteGuardar();
    if (visible()) {
      guardado.replaceChildren();
      $<HTMLElement>('[data-guardado-error-texto]', guardadoError).textContent = mensaje;
      guardadoError.hidden = false;
    }
    retroalimentar(null, 'error', mensaje);
  }
  return ok;
}

let espera: number | undefined;
opciones.addEventListener('change', (e) => {
  const input = e.target as HTMLInputElement;
  if (input.type !== 'radio') return;
  const opcion = Number(input.value);
  const pregunta = actual + 1;
  interactuo = true;
  respuestas[actual] = opcion; // la marca visual es inmediata
  pintarAvance();
  pintarNavegador();
  // Con las flechas se recorren varias opciones seguidas: se guarda la última (250 ms).
  window.clearTimeout(espera);
  espera = window.setTimeout(() => {
    const p = guardar(pregunta, opcion);
    pendientes.set(pregunta, p);
    void p.finally(() => pendientes.get(pregunta) === p && pendientes.delete(pregunta));
  }, 250);
});

$<HTMLButtonElement>('[data-reguardar]', form).addEventListener('click', () => {
  if (Object.keys(respuestasLocales()).length) void sincronizarLocales();
  else if (fallida) void guardar(fallida.pregunta, fallida.opcion);
});

// ─── Navegación ─────────────────────────────────────────────────────
anterior.addEventListener('click', () => {
  if (actual > 0) irA(actual - 1, true);
});
/** El botón "Enviar evaluación" visible: el del navegador o, en ≤ 640 px, el de la barra fija. */
const enviarVisible = () => (abrirEnvioMovil.offsetParent !== null ? abrirEnvioMovil : abrirEnvio);

function avanzar(): void {
  if (actual < intento!.preguntas.length - 1) irA(actual + 1, true);
  else enfocar(enviarVisible());
}
siguiente.addEventListener('click', avanzar);

// ─── Act. 18 · Atajos de teclado (modo de una mano) ──────────────────
let atajos = leerLocal(CLAVE_ATAJOS) !== 'no';

/** "Atajos: 1–4 para responder, Enter para seguir" con el rango real de la pregunta. */
function pintarAyudaAtajos(n: number): void {
  const rango = n > 1 ? `1–${n}` : '1';
  atajosAyuda.textContent = tx('evaluacion.atajosAyuda', { rango });
}

function pintarAtajos(): void {
  raiz.dataset.atajos = atajos ? 'si' : 'no';
  atajosInterruptor.setAttribute('aria-pressed', String(atajos));
  $<HTMLElement>('[data-atajos-estado]', atajosInterruptor).textContent = atajos ? tx('evaluacion.activados') : tx('evaluacion.desactivados');
  atajosAyuda.hidden = !atajos;
  if (atajos) campoOpciones.setAttribute('aria-describedby', 'atajos-ayuda');
  else campoOpciones.removeAttribute('aria-describedby');
}
pintarAtajos();

atajosInterruptor.addEventListener('click', async () => {
  atajos = !atajos;
  guardarLocal(CLAVE_ATAJOS, atajos ? null : 'no'); // try/catch dentro: sin almacenamiento, sigue igual
  pintarAtajos();
  retroalimentar(atajosInterruptor, 'exito', atajos ? tx('evaluacion.atajosActivados') : tx('evaluacion.atajosDesactivados'));
  await esperar(ESPERA_EXITO_MS);
  ponerEstado(atajosInterruptor, 'normal');
});

/** WCAG 2.1.4: los atajos de una tecla no actúan mientras se escribe. */
function esCampoDeTexto(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  if (el.isContentEditable || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) return true;
  if (el instanceof HTMLInputElement) return !['radio', 'checkbox', 'button', 'submit', 'reset'].includes(el.type);
  return false;
}

/** Elige la opción k de la pregunta visible (dispara el mismo autoguardado que el clic). */
function elegir(k: number): void {
  const input = opciones.querySelectorAll<HTMLInputElement>('input[type="radio"]')[k];
  if (!input) return;
  input.focus();
  if (input.checked) return; // ya estaba elegida: no se guarda otra vez
  input.checked = true;
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

raiz.addEventListener('keydown', (e) => {
  if (!atajos || !intento || form.hidden || contenido.hidden) return;
  if (e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey || e.isComposing) return;
  if (esCampoDeTexto(e.target) || document.querySelector('dialog[open]')) return;

  const total = Math.min(intento.preguntas[actual].opciones.length, MAX_ATAJOS);
  const tecla = e.key;
  let k = -1;
  if (/^[1-9]$/.test(tecla)) k = Number(tecla) - 1;
  else if (tecla.length === 1) k = LETRAS.indexOf(tecla.toUpperCase());
  if (k >= 0) {
    if (k >= total) return; // fuera del rango de esta pregunta: no hace nada
    e.preventDefault();
    if (!e.repeat) elegir(k);
    return;
  }

  // Enter sobre un botón o un enlace conserva su acción normal
  const enControl = (e.target as HTMLElement).closest('button, a, summary');
  if (tecla === 'Enter' && !enControl) {
    e.preventDefault();
    if (!e.repeat) avanzar();
  } else if (tecla === 'ArrowRight' || tecla === 'ArrowLeft') {
    // También sobre los radios: ← → cambian de pregunta (↑ ↓ siguen moviéndose entre opciones)
    e.preventDefault();
    if (e.repeat) return;
    if (tecla === 'ArrowRight') avanzar();
    else if (actual > 0) irA(actual - 1, true);
  }
});

// ─── Envío ──────────────────────────────────────────────────────────
function abrirModalEnvio(): void {
  if (!intento) return;
  const faltan = intento.preguntas.length - respondidas();
  const titulo = $<HTMLElement>('#modal-enviar [data-modal-titulo]');
  const texto = $<HTMLElement>('[data-envio-texto]');
  const icono = $<HTMLElement>('#modal-enviar .modal__icono');
  if (faltan > 0) {
    titulo.textContent = faltan === 1 ? tx('evaluacion.faltaUna') : tx('evaluacion.faltan', { n: faltan });
    texto.textContent = tx('evaluacion.faltanTexto');
    icono.hidden = false;
  } else {
    titulo.textContent = tx('evaluacion.confirmarTitulo');
    texto.textContent = tx('evaluacion.confirmarTexto', { n: intento.preguntas.length });
    icono.hidden = true;
  }
  envioError.hidden = true;
  ponerEstado(enviar, 'normal');
  // Foco en la acción segura: revisar (prevención de errores).
  abrirModal('modal-enviar', $<HTMLElement>('[data-revisar]'));
}
abrirEnvio.addEventListener('click', abrirModalEnvio);
abrirEnvioMovil.addEventListener('click', abrirModalEnvio);

$<HTMLButtonElement>('[data-revisar]').addEventListener('click', async () => {
  await cerrarModal('modal-enviar'); // Act. 23: espera la salida antes de llevar el foco a la pregunta
  const primeraSinResponder = respuestas.findIndex((r) => r === null);
  irA(primeraSinResponder >= 0 ? primeraSinResponder : actual, true);
});

// ─── PWA · Enviar necesita red ──────────────────────────────────────
// Sin conexión "Enviar evaluación" queda deshabilitado (aria-disabled) con el aviso; las respuestas siguen en
// el borrador del dispositivo. Al volver la red se habilita otra vez (no se envía solo).
function pintarEnvioRed(): void {
  const sin = sinRed();
  for (const aviso of document.querySelectorAll<HTMLElement>('[data-envio-sin-red]')) aviso.hidden = !sin;
  if (enviar.dataset.estado === 'cargando' || enviar.dataset.estado === 'exito') return;
  if (sin) enviar.setAttribute('aria-disabled', 'true');
  else enviar.removeAttribute('aria-disabled');
}
window.addEventListener('offline', pintarEnvioRed);
window.addEventListener('online', pintarEnvioRed);
pintarEnvioRed();

enviar.addEventListener('click', async () => {
  if (sinRed()) {
    pintarEnvioRed();
    retroalimentar(enviar, 'error', tx('pwa.enviarSinRed'));
    pintarEnvioRed(); // retroalimentar no debe devolverle el estado activo
    return;
  }
  if (estaOcupado(enviar) || !intento) return; // ningún envío doble
  procesar(enviar);
  envioError.hidden = true;
  const inicio = performance.now();
  await Promise.all(pendientes.values()); // primero, lo que se estaba guardando
  let status = 0;
  let datos: { destino?: string; mensaje?: string } = {};
  let sinConexion = false;
  // Act. 24: antes de enviar, las respuestas que quedaron en el dispositivo tienen que llegar al servidor
  // (si no, contarían como sin responder).
  const locales = Object.keys(respuestasLocales()).length;
  if (locales && !(await sincronizarLocales())) {
    sinConexion = sinRed();
    datos.mensaje = sinConexion
      ? tx('evaluacion.sinRedEnvioLocal')
      : tx('evaluacion.pendientesServidor');
  } else try {
    const r = await pedirJSON<typeof datos>(conSufijo('/api/evaluacion/enviar'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ intento: intento.id, curso: cursoId }),
    });
    status = r.respuesta.status;
    datos = r.datos;
  } catch (e) {
    sinConexion = (e as Error).message === 'sin-conexion';
    datos.mensaje = sinConexion
      ? tx('evaluacion.sinRedEnvio')
      : tx('evaluacion.servidorEnvio');
  }
  await completarCarga(inicio);
  // Enviar no se puede deshacer: queda pendiente y solo se reintenta cuando la persona lo pide.
  if (sinConexion) registrarPendiente({ id: 'enviar-evaluacion', texto: tx('evaluacion.pendienteEnviar'), reintentar: reintentarEnvio });
  else quitarPendiente('enviar-evaluacion');
  if (status === 200 && datos.destino) {
    guardarLocal(claveLocal(), null);
    retroalimentar(enviar, 'exito');
    await esperar(ESPERA_EXITO_MS);
    window.location.assign(datos.destino);
    return;
  }
  const texto = datos.mensaje ?? tx('evaluacion.noEnviada');
  $<HTMLElement>('[data-envio-error-texto]').textContent = texto;
  // Act. 23: si ya se había enviado (409), el aviso trae el enlace a su resultado.
  $<HTMLElement>('[data-envio-error-resultado]').hidden = status !== 409;
  envioError.hidden = false;
  retroalimentar(enviar, 'error', texto);
});

// ─── Carga ──────────────────────────────────────────────────────────
function mostrarVacio(r: Resumen): void {
  const h2 = $<HTMLElement>('h2', vacio);
  const p = $<HTMLElement>('.vacio__texto', vacio);
  const accion = $<HTMLAnchorElement>('[data-vacio-accion]', vacio);
  const textoAccion = $<HTMLElement>('[data-vacio-accion-texto]', vacio);
  const curso = r.curso?.titulo ?? tx('evaluacion.esteCurso');
  const textos: Record<string, [string, string, string, string]> = {
    bloqueada: [
      tx('evaluacion.bloqueada.titulo'),
      tx('evaluacion.bloqueada.texto', { completadas: r.completadas, total: r.total, curso }),
      tx('evaluacion.continuarCurso'),
      `/clase/${r.continuarClaseId}`,
    ],
    'sin-intentos': [tx('evaluacion.sinIntentos.titulo', { n: r.intentosMax }), tx('evaluacion.sinIntentos.texto'), tx('evaluacion.verResultado'), `/resultado/${cursoId}`],
    'sin-evaluacion': [
      tx('evaluacion.sinEvaluacion.titulo'),
      tx('evaluacion.sinEvaluacion.texto', { curso }),
      tx('evaluacion.sinEvaluacion.accion'),
      `/clase/${r.continuarClaseId}`,
    ],
    aprobada: [tx('evaluacion.aprobada.titulo'), tx('evaluacion.aprobada.texto', { curso }), tx('evaluacion.verResultado'), `/resultado/${cursoId}`],
    'no-inscrito': [tx('evaluacion.noInscrito.titulo'), tx('evaluacion.noInscrito.texto'), tx('evaluacion.noInscrito.accion'), `/cursos/${r.curso?.slug ?? ''}`],
    'no-encontrada': [tx('evaluacion.noEncontrada.titulo'), tx('evaluacion.noEncontrada.texto'), tx('evaluacion.noEncontrada.accion'), '/mis-cursos'],
  };
  const [titulo, texto, boton, href] = textos[r.estado] ?? textos['no-encontrada'];
  h2.textContent = titulo;
  p.textContent = texto;
  textoAccion.textContent = boton;
  accion.href = href;
  mostrar('vacio');
  anunciar(anuncio, titulo);
}

async function cargarRespuestas(reintento = false): Promise<boolean> {
  if (!intento) return false;
  const inicio = performance.now();
  try {
    const { respuesta, datos } = await pedirJSON<{ respuestas: (number | null)[] }>(
      conSufijo(`/api/evaluacion/respuestas?intento=${intento.id}`),
    );
    if (!respuesta.ok) throw new Error('servidor');
    await completarCarga(inicio);
    if (reintento) {
      retroalimentar(reconectar, 'exito', tx('evaluacion.respuestasCargadas'));
      await esperar(ESPERA_EXITO_MS);
      ponerEstado(reconectar, 'normal');
    }
    // Lo que ya respondió en esta sesión gana a lo guardado (es más nuevo).
    respuestas = datos.respuestas.map((r, i) => respuestas[i] ?? r);
    respuestasError.hidden = true;
    // Act. 24: lo que quedó en el dispositivo sin red se vuelve a guardar (si ya hay conexión).
    if (Object.keys(respuestasLocales()).length) {
      marcarPendienteGuardar();
      if (!sinRed()) void sincronizarLocales();
    }
    // Retoma en la primera sin responder (solo si aún no empezó a responder: no se le mueve de pregunta).
    if (!reintento && !interactuo) {
      const primera = respuestas.findIndex((r) => r === null);
      actual = primera >= 0 ? primera : 0;
    }
    pintarPregunta();
    return true;
  } catch {
    await completarCarga(inicio);
    respuestasError.hidden = false;
    if (reintento) retroalimentar(reconectar, 'error', tx('evaluacion.respuestasSiguen'));
    return false;
  }
}

async function cargar(reintento = false): Promise<boolean> {
  raiz.setAttribute('aria-busy', 'true');
  if (simular === 'cargando') return new Promise(() => {});
  const inicio = performance.now();
  try {
    const { respuesta, datos } = await pedirJSON<{ estado: string; resumen: Resumen; intento: Intento | null }>(
      conSufijo(`/api/evaluacion?curso=${cursoId}`),
    );
    if (respuesta.status === 401) {
      window.location.assign(`/login?volver=/evaluacion/${cursoId}`);
      return false;
    }
    if (!respuesta.ok) throw new Error('servidor');
    await completarCarga(inicio);
    if (reintento) {
      retroalimentar(reintentar, 'exito', tx('evaluacion.cargada'));
      await esperar(ESPERA_EXITO_MS);
      ponerEstado(reintentar, 'normal');
    }
    if (!datos.intento) {
      mostrarVacio(datos.resumen);
      return true;
    }
    intento = datos.intento;
    respuestas = intento.preguntas.map(() => null);
    // Act. 24: respuestas que quedaron en este dispositivo sin red (son las más nuevas).
    for (const [p, o] of Object.entries(respuestasLocales())) {
      if (Number(p) >= 1 && Number(p) <= respuestas.length) respuestas[Number(p) - 1] = o;
    }
    $<HTMLElement>('[data-titulo-esqueleto]').remove();
    const cursoTitulo = $<HTMLElement>('[data-curso-titulo]');
    cursoTitulo.textContent = intento.curso.titulo;
    // El título del curso es contenido (puede estar en quechua con la interfaz en español)
    if (intento.curso.tituloLang && intento.curso.tituloLang !== document.documentElement.lang) cursoTitulo.lang = intento.curso.tituloLang;
    $<HTMLElement>('[data-intento]').textContent = tx('evaluacion.intento', { n: intento.numero, max: intento.intentosMax });
    $<HTMLElement>('[data-nota-minima]').textContent = tx('evaluacion.notaMinima', { n: intento.notaMinima });
    $<HTMLElement>('[data-datos]').hidden = false;
    cargandoPregunta.hidden = true;
    form.hidden = false;
    mostrar('contenido');
    pintarPregunta();
    const ok = await cargarRespuestas();
    anunciar(anuncio, tx('evaluacion.anuncioInicio', { curso: intento.curso.titulo, n: intento.numero, max: intento.intentosMax, actual: actual + 1, total: intento.preguntas.length }));
    return ok || true;
  } catch {
    await completarCarga(inicio);
    mostrar('error');
    if (reintento) retroalimentar(reintentar, 'error', tx('evaluacion.sigue'));
    else anunciar(anuncio, tx('evaluacion.errorAnuncio'));
    return false;
  } finally {
    raiz.setAttribute('aria-busy', 'false');
  }
}

reintentar.addEventListener('click', async () => {
  if (estaOcupado(reintentar)) return;
  procesar(reintentar);
  if (await cargar(true)) enfocar($<HTMLElement>('[data-titulo-pagina]'));
});

reconectar.addEventListener('click', async () => {
  if (estaOcupado(reconectar)) return;
  procesar(reconectar);
  if (await cargarRespuestas(true)) enfocar($<HTMLElement>('#navegador-titulo'));
});

// Mientras hay respuestas sin guardar, avisar antes de salir (prevención de errores).
window.addEventListener('beforeunload', (e) => {
  if (pendientes.size || fallida) e.preventDefault();
});

void cargar();
