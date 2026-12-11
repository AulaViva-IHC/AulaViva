// Evaluación (final o de módulo): "Antes de empezar", una pregunta a la vez con 60 s y sin volver atrás.
//   GET  /api/evaluacion?curso&modulo        → estado + resumen (+ la pregunta actual si ya hay un intento empezado)
//   POST /api/evaluacion {curso, modulo}     → empieza el intento (orden al azar; el reloj corre desde ya)
//   GET  /api/evaluacion/respuestas?intento  → la opción ya elegida en la pregunta actual (si falla: parcial)
//   PUT  /api/evaluacion/respuestas          → autoguardado de la elección (borrador, aún se puede cambiar)
//   POST /api/evaluacion/confirmar           → confirma y pasa a la siguiente; en la última, envía el intento
// Reloj: el servidor manda el tiempo restante (recargar no lo reinicia). A los 10 s aviso por aria-live
// (assertive) y en rojo con el número; en 0 se confirma sin respuesta y pasa sola.
// "Siguiente" (Ctrl+→) queda aria-disabled hasta elegir; confirmar es definitivo (lo revisa el servidor).
// Alt+1…4 (evento "atajo:opcion" de atajos.ts) eligen A–D. Autoguardado (Act. 10): "Guardando…" → "Guardada"
// con earcon y vibración suaves (§5.8). Enviar el intento (modal) no se envía dos veces.
import { ponerEstado, estaOcupado } from './boton';
import { procesar, retroalimentar } from './multimodal';
import { abrirModal, cerrarModal } from './modal';
import { sinRed } from './conexion';
import { $, anunciar, completarCarga, enfocar, ESPERA_EXITO_MS, esperar, pedirJSON, plantilla, simulacion } from './util';
import { tx } from './textos';

interface CursoBreve {
  id: number;
  slug: string;
  titulo: string;
  tituloLang?: string;
}
interface ModuloBreve {
  id: number;
  numero: number;
  titulo: string;
}
interface Intento {
  id: number;
  numero: number;
  intentosMax: number;
  notaMinima: number;
  curso: CursoBreve;
  modulo: ModuloBreve | null;
  total: number;
  actual: number;
  tiempo: number;
  restanteMs: number;
  pregunta: { enunciado: string; opciones: string[] };
  elegida: number | null;
}
interface Resumen {
  estado: string;
  curso: CursoBreve | null;
  modulo: ModuloBreve | null;
  completadas: number;
  total: number;
  intentosUsados: number;
  intentosMax: number;
  notaMinima: number;
  /** Reglas del curso: evaluación final y evaluaciones de módulo (null = sin evaluaciones de módulo). */
  notaMinimaFinal: number;
  notaMinimaModulo: number | null;
  preguntas: number;
  tiempoPregunta: number;
  continuarClaseId: number | null;
  moduloPendiente: ModuloBreve | null;
  enCurso: boolean;
}
interface Respuesta {
  estado?: string;
  resumen?: Resumen;
  intento?: Intento | null;
  destino?: string | null;
  mensaje?: string;
  error?: string;
}

const LETRAS = ['A', 'B', 'C', 'D', 'E', 'F'];
const AVISO_S = 10;
const simular = simulacion();
const sufijo = simular ? `simular=${simular}` : '';
const conSufijo = (url: string) => (sufijo ? `${url}${url.includes('?') ? '&' : '?'}${sufijo}` : url);

const raiz = $<HTMLElement>('[data-evaluacion]');
const cursoId = Number(raiz.dataset.curso);
const moduloId = raiz.dataset.modulo ? Number(raiz.dataset.modulo) : null;
const regiones = {
  cargando: $<HTMLElement>('[data-region="cargando"]', raiz),
  inicio: $<HTMLElement>('[data-region="inicio"]', raiz),
  contenido: $<HTMLElement>('[data-region="contenido"]', raiz),
  vacio: $<HTMLElement>('[data-region="vacio"]', raiz),
  error: $<HTMLElement>('[data-region="error"]', raiz),
};
const reintentar = $<HTMLElement>('[data-accion="reintentar"]', regiones.error);
const anuncio = $<HTMLElement>('[data-anuncio-evaluacion]');
const anuncioTiempo = $<HTMLElement>('[data-anuncio-tiempo]');

const empezar = $<HTMLButtonElement>('[data-empezar]', regiones.inicio);
const inicioError = $<HTMLElement>('[data-inicio-error]', regiones.inicio);

const form = $<HTMLFormElement>('[data-form]', raiz);
const enunciado = $<HTMLElement>('[data-enunciado]', form);
const opciones = $<HTMLElement>('[data-opciones]', form);
const guardado = $<HTMLElement>('[data-guardado]', form);
const guardadoError = $<HTMLElement>('[data-guardado-error]', form);
const siguiente = $<HTMLButtonElement>('[data-siguiente]', form);
const navAyuda = $<HTMLElement>('[data-nav-ayuda]', form);
const navAyudaLector = $<HTMLElement>('[data-nav-ayuda-lector]', form);
const reloj = $<HTMLElement>('[data-reloj]', raiz);
const relojTexto = $<HTMLElement>('[data-reloj-texto]', reloj);
const respuestasError = $<HTMLElement>('[data-respuestas-error]', raiz);
const reconectar = $<HTMLElement>('[data-accion="reconectar"]', respuestasError);
const enviar = $<HTMLButtonElement>('[data-enviar]');
const envioError = $<HTMLElement>('[data-envio-error]');

let resumen: Resumen | null = null;
let intento: Intento | null = null;
let elegida: number | null = null;
let fin = 0; // performance.now() en que vence la pregunta actual
let tic = 0;
let avisado = false;
let confirmando = false;
let guardadoTimer = 0;

const esEs = () => document.documentElement.lang === 'es';

function mostrar(region: keyof typeof regiones): void {
  for (const [nombre, el] of Object.entries(regiones)) el.hidden = nombre !== region;
  raiz.setAttribute('aria-busy', String(region === 'cargando'));
}

function textoIntentos(r: { intentosMax: number; intentosUsados?: number; numero?: number }): string {
  if (r.intentosMax === 0) return tx('evaluacion.intentosSinLimite');
  const n = r.numero ?? (r.intentosUsados ?? 0) + 1;
  return tx('evaluacion.intento', { n, max: r.intentosMax });
}

// ─── Antes de empezar ─────────────────────────────────────────────
function pintarInicio(r: Resumen): void {
  $<HTMLElement>('[data-inicio-curso]', regiones.inicio).textContent = r.curso?.titulo ?? '';
  if (r.curso?.tituloLang && r.curso.tituloLang !== document.documentElement.lang) $<HTMLElement>('[data-inicio-curso]', regiones.inicio).lang = r.curso.tituloLang;
  $<HTMLElement>('[data-regla-preguntas]', regiones.inicio).textContent = tx('evaluacion.reglaPreguntas', { n: r.preguntas });
  $<HTMLElement>('[data-regla-tiempo]', regiones.inicio).textContent = tx('evaluacion.reglaTiempo', { n: r.tiempoPregunta });
  $<HTMLElement>('[data-regla-nota]', regiones.inicio).textContent = tx('evaluacion.notaMinima', { n: r.notaMinima });
  $<HTMLElement>('[data-regla-intentos]', regiones.inicio).textContent = textoIntentos(r);
  // Las dos reglas del curso, para que no se confundan: "Evaluación final: 14/20 · evaluaciones de módulo: 13/20".
  const notas = $<HTMLElement>('[data-regla-notas]', regiones.inicio);
  notas.hidden = r.notaMinimaModulo === null || r.notaMinimaModulo === undefined;
  if (!notas.hidden) notas.textContent = tx('evaluacion.reglaNotas', { final: r.notaMinimaFinal, modulo: r.notaMinimaModulo! });
  mostrar('inicio');
  enfocar($<HTMLElement>('[data-titulo-inicio]', regiones.inicio));
  anunciar(anuncio, tx('evaluacion.antesAnuncio', { n: r.preguntas, s: r.tiempoPregunta }));
}

empezar.addEventListener('click', async () => {
  if (estaOcupado(empezar)) return;
  procesar(empezar);
  inicioError.hidden = true;
  const inicio = performance.now();
  try {
    const { respuesta, datos } = await pedirJSON<Respuesta>(conSufijo('/api/evaluacion'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ curso: cursoId, modulo: moduloId }),
    });
    await completarCarga(inicio);
    if (!respuesta.ok) throw new Error('servidor');
    if (datos.destino) return void window.location.assign(datos.destino);
    if (!datos.intento) {
      if (datos.resumen) mostrarVacio(datos.resumen);
      return;
    }
    retroalimentar(empezar, 'exito', tx('evaluacion.empezadaAnuncio'));
    await esperar(ESPERA_EXITO_MS / 2);
    ponerEstado(empezar, 'normal');
    pintarIntento(datos.intento, true);
  } catch (e) {
    await completarCarga(inicio);
    const texto = (e as Error).message === 'sin-conexion' ? tx('evaluacion.sinRedEmpezar') : tx('evaluacion.errorEmpezar');
    $<HTMLElement>('[data-inicio-error-texto]', inicioError).textContent = texto;
    inicioError.hidden = false;
    retroalimentar(empezar, 'error', texto);
  }
});

// ─── Pregunta actual ──────────────────────────────────────────────
function pintarIntento(i: Intento, enfocarPregunta: boolean): void {
  intento = i;
  elegida = i.elegida;
  const titulo = $<HTMLElement>('[data-curso-titulo]', raiz);
  titulo.textContent = i.curso.titulo;
  if (i.curso.tituloLang && i.curso.tituloLang !== document.documentElement.lang) titulo.lang = i.curso.tituloLang;
  $<HTMLElement>('[data-intento]', raiz).textContent = textoIntentos(i);
  $<HTMLElement>('[data-nota-minima]', raiz).textContent = tx('evaluacion.notaMinima', { n: i.notaMinima });
  $<HTMLElement>('[data-pregunta-de]', raiz).textContent = tx('evaluacion.preguntaDe', { n: i.actual + 1, total: i.total });
  const barra = $<HTMLElement>('[data-avance-barra]', raiz);
  barra.style.width = `${Math.round((i.actual / i.total) * 100)}%`;

  // Preguntas y opciones son contenido de la base, en español.
  enunciado.textContent = `${i.actual + 1}. ${i.pregunta.enunciado}`;
  if (!esEs()) enunciado.lang = 'es';
  opciones.replaceChildren(
    ...i.pregunta.opciones.map((texto, k) => {
      const label = document.createElement('label');
      label.className = 'opcion';
      const input = document.createElement('input');
      input.type = 'radio';
      input.name = `pregunta-${i.id}-${i.actual}`;
      input.value = String(k);
      input.checked = elegida === k;
      const letra = document.createElement('span');
      letra.className = 'opcion__letra';
      letra.textContent = LETRAS[k] ?? String(k + 1);
      letra.setAttribute('aria-hidden', 'true');
      const t = document.createElement('span');
      t.className = 'opcion__texto';
      t.textContent = texto;
      if (!esEs()) t.lang = 'es';
      label.append(input, letra, t);
      if (k < 4) {
        const atajo = document.createElement('kbd');
        atajo.className = 'opcion__atajo max-sm:hidden';
        atajo.textContent = `Alt+${k + 1}`;
        atajo.setAttribute('aria-hidden', 'true');
        label.append(atajo);
      }
      const check = document.createElement('span');
      check.className = 'opcion__check';
      check.setAttribute('aria-hidden', 'true');
      check.append(plantilla('ic-check'));
      label.append(check);
      return label;
    }),
  );
  guardado.replaceChildren();
  delete guardado.dataset.estado;
  guardadoError.hidden = true;
  const ultima = i.actual === i.total - 1;
  $<HTMLElement>('[data-siguiente-texto]', siguiente).textContent = ultima ? tx('evaluacion.enviar') : tx('evaluacion.siguiente');
  siguiente.title = tx('atajos.conAtajo', { accion: ultima ? tx('evaluacion.enviar') : tx('evaluacion.siguiente'), atajo: 'Ctrl+→' });
  pintarSiguiente();
  arrancarReloj(i.restanteMs);
  mostrar('contenido');
  if (enfocarPregunta) enfocar(enunciado);
  anunciar(anuncio, tx('evaluacion.anunciarPregunta', { n: i.actual + 1, total: i.total, s: Math.ceil(i.restanteMs / 1000) }));
}

function pintarSiguiente(): void {
  const listo = elegida !== null;
  if (listo) siguiente.removeAttribute('aria-disabled');
  else siguiente.setAttribute('aria-disabled', 'true');
  const texto = listo ? tx('evaluacion.confirmarAyuda') : tx('evaluacion.eligeParaSeguir');
  navAyuda.textContent = texto;
  navAyudaLector.textContent = texto;
}

// ─── Reloj ────────────────────────────────────────────────────────
function formatear(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function arrancarReloj(restanteMs: number): void {
  window.clearInterval(tic);
  fin = performance.now() + Math.max(0, restanteMs);
  // Si llega (recargar, volver a la pestaña) con 10 s o menos, se avisa una vez con lo que queda de verdad.
  avisado = restanteMs <= AVISO_S * 1000;
  if (avisado && restanteMs > 0) anunciar(anuncioTiempo, tx('evaluacion.avisoTiempo', { s: Math.ceil(restanteMs / 1000) }));
  delete reloj.dataset.poco;
  const pintar = () => {
    const quedan = fin - performance.now();
    relojTexto.textContent = formatear(quedan);
    reloj.setAttribute('aria-label', tx('evaluacion.tiempoQueda', { s: Math.max(0, Math.ceil(quedan / 1000)) }));
    if (quedan <= AVISO_S * 1000) reloj.dataset.poco = '';
    if (!avisado && quedan <= AVISO_S * 1000) {
      avisado = true;
      anunciar(anuncioTiempo, tx('evaluacion.avisoTiempo', { s: AVISO_S }));
    }
    if (quedan <= 0) {
      window.clearInterval(tic);
      void tiempoAgotado();
    }
  };
  pintar();
  tic = window.setInterval(pintar, 250);
}

async function tiempoAgotado(): Promise<void> {
  if (!intento) return;
  void cerrarModal('modal-enviar');
  anunciar(anuncioTiempo, tx('evaluacion.tiempoAgotado'));
  retroalimentar(null, 'error', tx('evaluacion.tiempoAgotado'));
  await confirmar(null);
}

// ─── Elegir y autoguardar ─────────────────────────────────────────
function elegir(k: number, desdeAtajo: boolean): void {
  if (!intento || confirmando || k < 0 || k >= intento.pregunta.opciones.length) return;
  elegida = k;
  const input = opciones.querySelectorAll<HTMLInputElement>('input')[k];
  if (input) {
    input.checked = true;
    if (desdeAtajo) input.focus();
  }
  pintarSiguiente();
  window.clearTimeout(guardadoTimer);
  guardadoTimer = window.setTimeout(() => void guardarBorrador(k), 250);
}

opciones.addEventListener('change', (e) => {
  const input = e.target as HTMLInputElement;
  if (input.type === 'radio') elegir(Number(input.value), false);
});

document.addEventListener('atajo:opcion', (e) => {
  const { indice } = (e as CustomEvent<{ indice: number }>).detail;
  if (!intento || regiones.contenido.hidden) return;
  e.preventDefault();
  if (indice >= intento.pregunta.opciones.length) return;
  retroalimentar(null, 'presionar');
  elegir(indice, true);
});

function pintarGuardado(estado: 'guardando' | 'guardada'): void {
  guardado.dataset.estado = estado;
  if (estado === 'guardando') {
    const giro = document.createElement('span');
    giro.className = 'girador';
    giro.setAttribute('aria-hidden', 'true');
    guardado.replaceChildren(giro, document.createTextNode(tx('evaluacion.guardando')));
  } else {
    guardado.replaceChildren(plantilla('ic-guardada'), document.createTextNode(tx('evaluacion.guardada')));
  }
}

async function guardarBorrador(k: number): Promise<void> {
  if (!intento) return;
  const indice = intento.actual;
  pintarGuardado('guardando');
  try {
    const { respuesta, datos } = await pedirJSON<Respuesta>(conSufijo('/api/evaluacion/respuestas'), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ intento: intento.id, pregunta: indice, opcion: k }),
    });
    if (intento?.actual !== indice) return;
    if (respuesta.status === 409) {
      // La pregunta ya venció o se confirmó: se recarga el estado real.
      await recargarEstado(datos.mensaje);
      return;
    }
    if (!respuesta.ok) throw new Error('servidor');
    pintarGuardado('guardada');
    guardadoError.hidden = true;
    retroalimentar(null, 'exito-suave', tx('evaluacion.respuestaGuardada', { letra: LETRAS[k], n: indice + 1 }));
  } catch {
    // No se guardó el borrador: no pasa nada grave, la respuesta se envía al confirmar.
    guardado.replaceChildren();
    delete guardado.dataset.estado;
  }
}

// ─── Confirmar ────────────────────────────────────────────────────
siguiente.addEventListener('click', () => {
  if (!intento || estaOcupado(siguiente) || confirmando) return;
  if (siguiente.getAttribute('aria-disabled') === 'true') {
    retroalimentar(siguiente, 'error', tx('evaluacion.eligeParaSeguir'));
    window.setTimeout(() => ponerEstado(siguiente, 'normal'), 600);
    return;
  }
  if (intento.actual === intento.total - 1) {
    envioError.hidden = true;
    abrirModal('modal-enviar', enviar);
    return;
  }
  void confirmar(elegida, siguiente);
});

enviar.addEventListener('click', () => {
  if (estaOcupado(enviar) || confirmando) return;
  void confirmar(elegida, enviar);
});

async function confirmar(opcion: number | null, boton?: HTMLButtonElement): Promise<void> {
  if (!intento || confirmando) return;
  confirmando = true;
  window.clearTimeout(guardadoTimer);
  if (boton) procesar(boton);
  const inicio = performance.now();
  const indice = intento.actual;
  let status = 0;
  let datos: Respuesta & { ok?: boolean; nota?: number; aprobado?: boolean } = {};
  try {
    const r = await pedirJSON<typeof datos>(conSufijo('/api/evaluacion/confirmar'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ intento: intento.id, pregunta: indice, opcion, curso: cursoId, modulo: moduloId }),
    });
    status = r.respuesta.status;
    datos = r.datos;
  } catch (e) {
    datos.mensaje = (e as Error).message === 'sin-conexion' || sinRed() ? tx('evaluacion.sinRedConfirmar') : tx('evaluacion.servidorConfirmar');
  }
  await completarCarga(inicio);
  confirmando = false;

  if (status === 200 && datos.destino) {
    if (boton) retroalimentar(boton, 'exito', tx('evaluacion.enviada'));
    else retroalimentar(null, 'exito', tx('evaluacion.enviada'));
    window.clearInterval(tic);
    await esperar(ESPERA_EXITO_MS);
    window.location.assign(datos.destino);
    return;
  }
  if (status === 200 && datos.intento) {
    if (boton) ponerEstado(boton, 'normal');
    pintarIntento(datos.intento, true);
    return;
  }
  if (status === 409) {
    // Ya confirmada o vencida: el servidor dice dónde sigue.
    if (boton) ponerEstado(boton, 'normal');
    await cerrarModal('modal-enviar');
    if (datos.destino) return void window.location.assign(datos.destino);
    if (datos.intento) {
      pintarIntento(datos.intento, true);
      if (datos.mensaje) anunciar(anuncioTiempo, datos.mensaje);
      return;
    }
  }
  if (status === 401) return void window.location.assign(`/login?volver=${encodeURIComponent(location.pathname + location.search)}`);
  const texto = datos.mensaje ?? tx('evaluacion.servidorConfirmar');
  const destino = boton === enviar ? envioError : guardadoError;
  $<HTMLElement>(boton === enviar ? '[data-envio-error-texto]' : '[data-guardado-error-texto]', destino).textContent = texto;
  destino.hidden = false;
  if (boton) retroalimentar(boton, 'error', texto);
  else anunciar(anuncioTiempo, texto);
  // Sin respuesta por el tiempo y sin red: se vuelve a intentar en unos segundos.
  if (opcion === null && !boton) window.setTimeout(() => void confirmar(null), 3000);
}

async function recargarEstado(mensaje?: string): Promise<void> {
  const r = await pedirJSON<Respuesta>(conSufijo(`/api/evaluacion?curso=${cursoId}${moduloId ? `&modulo=${moduloId}` : ''}`)).catch(() => null);
  if (!r?.respuesta.ok) return;
  if (r.datos.destino) return void window.location.assign(r.datos.destino);
  if (r.datos.intento) pintarIntento(r.datos.intento, true);
  if (mensaje) anunciar(anuncioTiempo, mensaje);
}

// ─── Vacío ────────────────────────────────────────────────────────
function mostrarVacio(r: Resumen): void {
  const h2 = $<HTMLElement>('h2', regiones.vacio);
  const p = $<HTMLElement>('.vacio__texto', regiones.vacio);
  const accion = $<HTMLAnchorElement>('[data-vacio-accion]', regiones.vacio);
  const textoAccion = $<HTMLElement>('[data-vacio-accion-texto]', regiones.vacio);
  const curso = r.curso?.titulo ?? tx('evaluacion.esteCurso');
  const m = r.modulo;
  const conModulo = m ? `?modulo=${m.id}` : '';
  const textos: Record<string, [string, string, string, string]> = {
    bloqueada: m
      ? [tx('evaluacion.bloqueadaModulo.titulo', { n: m.numero }), tx('evaluacion.bloqueadaModulo.texto', { completadas: r.completadas, total: r.total, n: m.numero }), tx('evaluacion.continuarCurso'), `/clase/${r.continuarClaseId}`]
      : [tx('evaluacion.bloqueada.titulo'), tx('evaluacion.bloqueada.texto', { completadas: r.completadas, total: r.total, curso }), tx('evaluacion.continuarCurso'), `/clase/${r.continuarClaseId}`],
    'modulos-pendientes': [
      tx('evaluacion.modulosPendientes.titulo'),
      tx('evaluacion.modulosPendientes.texto', { n: r.moduloPendiente?.numero ?? '' }),
      tx('evaluacion.modulosPendientes.accion', { n: r.moduloPendiente?.numero ?? '' }),
      `/evaluacion/${cursoId}?modulo=${r.moduloPendiente?.id ?? ''}`,
    ],
    'sin-intentos': [tx('evaluacion.sinIntentos.titulo', { n: r.intentosMax }), tx('evaluacion.sinIntentos.texto'), tx('evaluacion.verResultado'), `/resultado/${cursoId}${conModulo}`],
    'sin-evaluacion': [tx('evaluacion.sinEvaluacion.titulo'), tx('evaluacion.sinEvaluacion.texto', { curso }), tx('evaluacion.sinEvaluacion.accion'), `/clase/${r.continuarClaseId}`],
    aprobada: m
      ? [tx('evaluacion.aprobadaModulo.titulo', { n: m.numero }), tx('evaluacion.aprobadaModulo.texto'), tx('evaluacion.verResultado'), `/resultado/${cursoId}${conModulo}`]
      : [tx('evaluacion.aprobada.titulo'), tx('evaluacion.aprobada.texto', { curso }), tx('evaluacion.verResultado'), `/resultado/${cursoId}`],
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

// ─── Cargar ───────────────────────────────────────────────────────
async function cargarBorrador(reintento = false): Promise<void> {
  if (!intento) return;
  const id = intento.id;
  try {
    const { respuesta, datos } = await pedirJSON<{ actual: number; elegida: number | null }>(conSufijo(`/api/evaluacion/respuestas?intento=${id}`));
    if (!respuesta.ok) throw new Error('servidor');
    respuestasError.hidden = true;
    if (reintento) {
      retroalimentar(reconectar, 'exito', tx('evaluacion.respuestasCargadas'));
      await esperar(ESPERA_EXITO_MS);
      ponerEstado(reconectar, 'normal');
    }
    if (intento?.id === id && intento.actual === datos.actual && datos.elegida !== null && elegida === null) {
      elegida = datos.elegida;
      const input = opciones.querySelectorAll<HTMLInputElement>('input')[datos.elegida];
      if (input) input.checked = true;
      pintarSiguiente();
    }
  } catch {
    respuestasError.hidden = false;
    if (reintento) retroalimentar(reconectar, 'error', tx('evaluacion.respuestasSiguen'));
  }
}

async function cargar(reintento = false): Promise<void> {
  if (simular === 'cargando') {
    mostrar('cargando');
    return;
  }
  const inicio = performance.now();
  try {
    const { respuesta, datos } = await pedirJSON<Respuesta>(conSufijo(`/api/evaluacion?curso=${cursoId}${moduloId ? `&modulo=${moduloId}` : ''}`));
    if (respuesta.status === 401) return void window.location.assign(`/login?volver=${encodeURIComponent(location.pathname + location.search)}`);
    if (!respuesta.ok || !datos.resumen) throw new Error('servidor');
    await completarCarga(inicio);
    if (reintento) {
      retroalimentar(reintentar, 'exito', tx('evaluacion.cargada'));
      await esperar(ESPERA_EXITO_MS);
      ponerEstado(reintentar, 'normal');
    }
    resumen = datos.resumen;
    if (datos.destino) return void window.location.assign(datos.destino);
    if (datos.estado !== 'disponible') return mostrarVacio(resumen);
    if (datos.intento) {
      pintarIntento(datos.intento, false);
      void cargarBorrador();
      return;
    }
    pintarInicio(resumen);
  } catch {
    await completarCarga(inicio);
    mostrar('error');
    if (reintento) retroalimentar(reintentar, 'error', tx('evaluacion.sigue'));
    else anunciar(anuncio, tx('evaluacion.errorAnuncio'));
  }
}

reintentar.addEventListener('click', () => {
  if (estaOcupado(reintentar)) return;
  procesar(reintentar);
  void cargar(true);
});
reconectar.addEventListener('click', () => {
  if (estaOcupado(reconectar)) return;
  procesar(reconectar);
  void cargarBorrador(true);
});

// Volver a la pestaña: el reloj del servidor manda (por si el navegador frenó los temporizadores).
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && intento && !regiones.contenido.hidden && !confirmando && !simular) void recargarEstado();
});

void cargar();
