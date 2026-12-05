// Resultado de la evaluación + "Obtener certificado" con el modal "Confirma tu nombre".
//   /api/resultado             → nota y cifras (cargando, vacío, error reales)
//   /api/certificados/estado   → si ya se emitió y con qué nombre (si falla: parcial con "Reconectar")
// Confirmar y emitir (BotonMultimodal completo): "Emitiendo…" → "¡Emitido!" → Mis certificados.
// Corregir el nombre: validación al salir del campo y al guardar (mismas reglas que el registro).
import { ponerEstado, estaOcupado } from './boton';
import { procesar, retroalimentar } from './multimodal';
import { abrirModal } from './modal';
import { accionSinRed, quitarPendiente, sinRed } from './conexion';

// Act. 24: si se cierra el modal, lo pendiente de ese modal se descarta (la persona canceló).
const modalNombreAbierto = () => (document.getElementById('modal-nombre') as HTMLDialogElement | null)?.open === true;
document.getElementById('modal-nombre')?.addEventListener('close', () => {
  quitarPendiente('emitir-certificado');
  quitarPendiente('corregir-nombre');
});
import { limpiarError, mostrarError } from './campo';
import { $, anunciar, completarCarga, enfocar, ESPERA_EXITO_MS, esperar, pedirJSON, simulacion } from './util';
import { idiomaUI, tx } from './textos';
import { normalizarNombre, validarNombre } from '../lib/validacion';

interface Resultado {
  curso: { id: number; slug: string; titulo: string; tituloLang?: string };
  ultimo: { numero: number; correctas: number; total: number; nota: number };
  mejorNota: number;
  aprobado: boolean;
  notaMinima: number;
  intentosUsados: number;
  intentosMax: number;
  porcentajeContenido: number;
  repasar: { preguntas: number[]; clase: { id: number; codigo: string; titulo: string } }[];
  /** Evaluación de módulo (sin certificado) o null = final. */
  modulo: { id: number; numero: number; titulo: string } | null;
  /** Módulo aprobado: lo que sigue (la primera clase del siguiente módulo o la evaluación final). */
  siguiente: { tipo: 'clase'; id: number; codigo: string } | { tipo: 'final' } | null;
}

const simular = simulacion();
const sufijo = simular ? `simular=${simular}` : '';
const conSufijo = (url: string) => (sufijo ? `${url}${url.includes('?') ? '&' : '?'}${sufijo}` : url);

const raiz = $<HTMLElement>('[data-resultado]');
const cursoId = Number(raiz.dataset.curso);
const moduloId = raiz.dataset.modulo ? Number(raiz.dataset.modulo) : null;
const conModulo = moduloId ? `modulo=${moduloId}` : '';
/** La evaluación de este resultado (con ?modulo si es de un módulo). */
const hrefEvaluacion = `/evaluacion/${cursoId}${moduloId ? `?modulo=${moduloId}` : ''}`;
const contenido = $<HTMLElement>('[data-region="contenido"]', raiz);
const vacio = $<HTMLElement>('[data-region="vacio"]', raiz);
const error = $<HTMLElement>('[data-region="error"]', raiz);
const reintentar = $<HTMLElement>('[data-accion="reintentar"]', error);
const anuncio = $<HTMLElement>('[data-anuncio-resultado]');

const accionCargando = $<HTMLElement>('[data-accion-cargando]', raiz);
const accionCertificado = $<HTMLElement>('[data-accion-certificado]', raiz);
const obtener = $<HTMLButtonElement>('[data-obtener]', raiz);
const accionEnlace = $<HTMLElement>('[data-accion-enlace]', raiz);
const accionPrincipal = $<HTMLAnchorElement>('[data-accion-principal]', raiz);
const certError = $<HTMLElement>('[data-cert-error]', raiz);
const reconectar = $<HTMLElement>('[data-accion="reconectar"]', certError);

const vistaConfirmar = $<HTMLElement>('[data-vista="confirmar"]');
const vistaCorregir = $<HTMLFormElement>('[data-vista="corregir"]');
const tituloModal = $<HTMLElement>('#modal-nombre [data-modal-titulo]');
const nombreCert = $<HTMLElement>('[data-nombre-cert]');
const emitir = $<HTMLButtonElement>('[data-emitir]');
const emitirError = $<HTMLElement>('[data-emitir-error]');
const inputNombre = $<HTMLInputElement>('#nombre-nuevo');
const guardarNombre = $<HTMLButtonElement>('[data-guardar-nombre]');

let resultado: Resultado | null = null;
let nombre = '';

function mostrar(region: 'contenido' | 'vacio' | 'error'): void {
  contenido.hidden = region !== 'contenido';
  vacio.hidden = region !== 'vacio';
  error.hidden = region !== 'error';
}

function pintar(r: Resultado, primerNombre: string): void {
  pintarCeja(r.curso, r.modulo);
  $<HTMLElement>('[data-nota]').textContent = String(r.ultimo.nota);
  const anillo = $<HTMLElement>('[data-anillo]');
  anillo.setAttribute('aria-label', tx('resultado.notaEtiqueta', { n: r.ultimo.nota }));
  if (r.ultimo.nota < r.notaMinima) anillo.dataset.tono = 'bajo';
  const avance = $<SVGCircleElement>('[data-anillo-avance]');
  const total = Number(avance.dataset.circunferencia);
  void avance.getBoundingClientRect();
  // Como propiedad de estilo (no atributo): así la transición de CSS siempre se dispara.
  avance.style.strokeDashoffset = String(total * (1 - r.ultimo.nota / 20));

  const aprobo = r.aprobado;
  $<HTMLElement>('[data-veredicto]').hidden = false;
  $<HTMLElement>('[data-badge-aprobado]').hidden = !aprobo;
  $<HTMLElement>('[data-badge-desaprobado]').hidden = aprobo;
  $<HTMLElement>('[data-titulo-esqueleto]')?.remove();
  const sinLimite = r.intentosMax === 0;
  const quedan = sinLimite ? Infinity : r.intentosMax - r.intentosUsados;
  $<HTMLElement>('[data-titulo]').textContent = aprobo ? tx('resultado.aprobaste', { nombre: primerNombre }) : tx('resultado.noAlcanzo', { nombre: primerNombre });
  $<HTMLElement>('[data-texto]').textContent = r.modulo
    ? aprobo
      ? r.siguiente?.tipo === 'final'
        ? tx('resultado.textoModuloFinal', { n: r.modulo.numero })
        : tx('resultado.textoModuloAprobado', { n: r.modulo.numero })
      : tx('resultado.textoModuloReprobado', { minima: r.notaMinima })
    : aprobo
    ? r.ultimo.nota >= r.notaMinima
      ? tx('resultado.textoAprobado')
      : tx('resultado.textoMejor', { nota: r.ultimo.nota, mejor: r.mejorNota })
    : quedan > 0
      ? quedan === 1
        ? tx('resultado.textoQuedaUno', { minima: r.notaMinima })
        : tx('resultado.textoQuedan', { minima: r.notaMinima, n: quedan })
      : tx('resultado.textoSinIntentos', { minima: r.notaMinima, max: r.intentosMax });
  $<HTMLElement>('[data-cifra="correctas"]').textContent = tx('resultado.deTotal', { n: r.ultimo.correctas, total: r.ultimo.total });
  $<HTMLElement>('[data-cifra="mejor"]').textContent = `${r.mejorNota}/20`;
  $<HTMLElement>('[data-cifra="intentos"]').textContent = sinLimite
    ? tx('resultado.intentosSinLimite', { n: r.intentosUsados })
    : tx('resultado.deTotal', { n: r.intentosUsados, total: r.intentosMax });
  $<HTMLElement>('[data-cifra="contenido"]').textContent = `${r.porcentajeContenido} %`;
  pintarRepasar(r.repasar ?? []);
}

/** "Repasa la clase X.Y: <título>" por cada clase de la que salió una pregunta fallada (enlace a la clase). */
function pintarRepasar(repasar: Resultado['repasar']): void {
  const region = $<HTMLElement>('[data-repasar]');
  region.hidden = repasar.length === 0;
  const lista = new Intl.ListFormat(idiomaUI() === 'en' ? 'en' : 'es', { type: 'conjunction' });
  $<HTMLElement>('[data-repasar-lista]', region).replaceChildren(
    ...repasar.map(({ preguntas, clase }) => {
      const a = document.createElement('a');
      a.href = `/clase/${clase.id}`;
      const linea = document.createElement('span');
      linea.className = 'repasar__clase';
      const titulo = document.createElement('span');
      titulo.textContent = clase.titulo;
      // Las clases son contenido en español
      if (document.documentElement.lang !== 'es') titulo.lang = 'es';
      linea.append(`${tx('resultado.repasarClase', { codigo: clase.codigo })} `, titulo);
      const fallo = document.createElement('span');
      fallo.className = 'repasar__fallo';
      fallo.textContent =
        preguntas.length === 1
          ? tx('resultado.repasarPregunta', { n: preguntas[0] })
          : tx('resultado.repasarPreguntas', { n: lista.format(preguntas.map(String)) });
      a.append(linea, fallo);
      const li = document.createElement('li');
      li.append(a);
      return li;
    }),
  );
}

/** "Evaluación final de <curso>": el título del curso lleva su propio lang si no es el de la interfaz. */
function pintarCeja(curso: Resultado['curso'], modulo: Resultado['modulo']): void {
  const ceja = $<HTMLElement>('[data-ceja]');
  const marca = '@@curso@@';
  const [antes, despues = ''] = (modulo ? tx('resultado.cejaModulo', { n: modulo.numero, curso: marca }) : tx('resultado.ceja', { curso: marca })).split(marca);
  const titulo = document.createElement('span');
  titulo.textContent = curso.titulo;
  if (curso.tituloLang && curso.tituloLang !== document.documentElement.lang) titulo.lang = curso.tituloLang;
  ceja.replaceChildren(antes, titulo, despues);
}

/** Acción principal según el resultado y el certificado (Ley de Hick: una sola amarilla). */
function pintarAccion(codigo: string | null): void {
  const r = resultado!;
  accionCargando.hidden = true;
  accionCertificado.hidden = true;
  accionEnlace.hidden = true;
  const texto = $<HTMLElement>('[data-accion-principal-texto]', accionPrincipal);
  if (r.modulo) {
    // Módulo: sin certificado. Aprobado → lo que sigue; reprobado → intentar de nuevo (intentos sin límite).
    if (r.aprobado && r.siguiente?.tipo === 'clase') {
      accionPrincipal.href = `/clase/${r.siguiente.id}`;
      texto.textContent = tx('resultado.siguienteModulo', { codigo: r.siguiente.codigo });
    } else if (r.aprobado && r.siguiente?.tipo === 'final') {
      accionPrincipal.href = `/evaluacion/${cursoId}`;
      texto.textContent = tx('resultado.irFinal');
    } else if (r.aprobado) {
      accionPrincipal.href = '/mis-cursos';
      texto.textContent = tx('resultado.volver');
    } else {
      accionPrincipal.href = hrefEvaluacion;
      texto.textContent = tx('resultado.intentarDeNuevo');
    }
    accionEnlace.hidden = false;
    return;
  }
  if (r.aprobado && !codigo) {
    accionCertificado.hidden = false;
    return;
  }
  if (r.aprobado && codigo) {
    accionPrincipal.href = `/certificados?codigo=${codigo}`;
    texto.textContent = tx('resultado.verCertificado');
  } else if (r.intentosUsados < r.intentosMax) {
    accionPrincipal.href = `/evaluacion/${cursoId}`;
    texto.textContent = tx('resultado.rendirIntento', { n: r.intentosUsados + 1, max: r.intentosMax });
  } else {
    return; // sin intentos: solo "Volver a Mis cursos"
  }
  accionEnlace.hidden = false;
}

async function cargarCertificado(reintento = false): Promise<boolean> {
  if (!resultado) return false;
  if (!resultado.aprobado || resultado.modulo) {
    pintarAccion(null);
    return true;
  }
  const inicio = performance.now();
  try {
    const { respuesta, datos } = await pedirJSON<{ codigo: string | null; nombre: string }>(
      conSufijo(`/api/certificados/estado?curso=${cursoId}`),
    );
    if (!respuesta.ok) throw new Error('servidor');
    await completarCarga(inicio);
    if (reintento) {
      retroalimentar(reconectar, 'exito', tx('resultado.certCargado'));
      await esperar(ESPERA_EXITO_MS);
      ponerEstado(reconectar, 'normal');
    }
    nombre = datos.nombre;
    certError.hidden = true;
    pintarAccion(datos.codigo);
    return true;
  } catch {
    await completarCarga(inicio);
    accionCargando.hidden = true;
    certError.hidden = false;
    if (reintento) retroalimentar(reconectar, 'error', tx('resultado.sigue'));
    return false;
  }
}

async function cargar(reintento = false): Promise<boolean> {
  raiz.setAttribute('aria-busy', 'true');
  if (simular === 'cargando') return new Promise(() => {});
  const inicio = performance.now();
  try {
    const { respuesta, datos } = await pedirJSON<{ resultado: Resultado | null; estado: string; primerNombre: string }>(
      conSufijo(`/api/resultado?curso=${cursoId}${conModulo ? `&${conModulo}` : ''}`),
    );
    if (respuesta.status === 401) {
      window.location.assign(`/login?volver=${encodeURIComponent(location.pathname + location.search)}`);
      return false;
    }
    if (!respuesta.ok) throw new Error('servidor');
    await completarCarga(inicio);
    if (reintento) {
      retroalimentar(reintentar, 'exito', tx('resultado.cargado'));
      await esperar(ESPERA_EXITO_MS);
      ponerEstado(reintentar, 'normal');
    }
    if (!datos.resultado) {
      // Vacío: si la evaluación aún está bloqueada, la acción lleva a las clases.
      const a = $<HTMLAnchorElement>('[data-vacio-accion]', vacio);
      if (datos.estado === 'bloqueada' || datos.estado === 'sin-evaluacion') {
        a.href = '/mis-cursos';
        a.querySelector('.boton__contenido')!.textContent = tx('resultado.continuarClases');
      }
      if (datos.estado === 'sin-evaluacion') {
        $<HTMLElement>('h2', vacio).textContent = tx('resultado.sinEvaluacion');
        $<HTMLElement>('.vacio__texto', vacio).textContent = tx('resultado.sinEvaluacionTexto');
      }
      mostrar('vacio');
      anunciar(anuncio, datos.estado === 'sin-evaluacion' ? tx('resultado.sinEvaluacionAnuncio') : tx('resultado.noRindesAnuncio'));
      return true;
    }
    resultado = datos.resultado;
    mostrar('contenido');
    pintar(datos.resultado, datos.primerNombre);
    anunciar(
      anuncio,
      tx('resultado.anuncio', { veredicto: datos.resultado.aprobado ? tx('resultado.aprobado') : tx('resultado.desaprobado'), n: datos.resultado.ultimo.nota }),
    );
    await cargarCertificado();
    return true;
  } catch {
    await completarCarga(inicio);
    mostrar('error');
    if (reintento) retroalimentar(reintentar, 'error', tx('resultado.resultadoSigue'));
    else anunciar(anuncio, tx('resultado.errorAnuncio'));
    return false;
  } finally {
    raiz.setAttribute('aria-busy', 'false');
  }
}

// ─── Modal "Confirma tu nombre" ─────────────────────────────────────
function vistaModal(cual: 'confirmar' | 'corregir'): void {
  vistaConfirmar.hidden = cual !== 'confirmar';
  vistaCorregir.hidden = cual !== 'corregir';
  tituloModal.textContent = cual === 'confirmar' ? tx('resultado.confirmaNombre') : tx('resultado.corrigeNombre');
}

obtener.addEventListener('click', () => {
  nombreCert.textContent = nombre;
  emitirError.hidden = true;
  vistaModal('confirmar');
  ponerEstado(emitir, 'normal');
  abrirModal('modal-nombre', $<HTMLElement>('[data-corregir]'));
});

$<HTMLButtonElement>('[data-corregir]').addEventListener('click', () => {
  inputNombre.value = nombre;
  limpiarError(inputNombre);
  vistaModal('corregir');
  inputNombre.focus();
  inputNombre.select();
});

$<HTMLButtonElement>('[data-cancelar-correccion]').addEventListener('click', () => {
  vistaModal('confirmar');
  $<HTMLElement>('[data-corregir]').focus();
});

// Validación al salir del campo (prevención de errores).
inputNombre.addEventListener('blur', () => {
  const error = validarNombre(normalizarNombre(inputNombre.value), idiomaUI());
  if (error) mostrarError(inputNombre, error);
  else limpiarError(inputNombre);
});
inputNombre.addEventListener('input', () => {
  if (!validarNombre(normalizarNombre(inputNombre.value), idiomaUI())) limpiarError(inputNombre);
});

vistaCorregir.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (estaOcupado(guardarNombre)) return;
  const nuevo = normalizarNombre(inputNombre.value);
  const errorLocal = validarNombre(nuevo, idiomaUI());
  if (errorLocal) {
    mostrarError(inputNombre, errorLocal, { sacudir: true });
    retroalimentar(guardarNombre, 'error', errorLocal);
    inputNombre.focus();
    return;
  }
  procesar(guardarNombre);
  const inicio = performance.now();
  let datos: { nombre?: string; mensaje?: string } = {};
  let ok = false;
  try {
    const r = await pedirJSON<typeof datos>(conSufijo('/api/perfil/nombre'), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nombre: nuevo }),
    });
    ok = r.respuesta.ok;
    datos = r.datos;
  } catch {
    datos.mensaje = tx('resultado.noGuardo');
  }
  await completarCarga(inicio);
  if (!ok && sinRed()) {
    accionSinRed(guardarNombre, {
      id: 'corregir-nombre',
      texto: tx('resultado.pendienteNombre'),
      reintentar: () => modalNombreAbierto() && guardarNombre.click(),
    });
    return;
  }
  quitarPendiente('corregir-nombre');
  if (!ok) {
    const texto = datos.mensaje ?? tx('resultado.noGuardoNombre');
    mostrarError(inputNombre, texto, { sacudir: true });
    retroalimentar(guardarNombre, 'error', texto);
    return;
  }
  retroalimentar(guardarNombre, 'exito');
  nombre = datos.nombre ?? nuevo;
  nombreCert.textContent = nombre;
  await esperar(ESPERA_EXITO_MS);
  ponerEstado(guardarNombre, 'normal');
  vistaModal('confirmar');
  emitir.focus();
});

emitir.addEventListener('click', async () => {
  if (estaOcupado(emitir)) return; // ningún envío doble
  procesar(emitir);
  emitirError.hidden = true;
  const inicio = performance.now();
  let status = 0;
  let datos: { destino?: string; mensaje?: string } = {};
  try {
    const r = await pedirJSON<typeof datos>(conSufijo('/api/certificados'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ curso: cursoId, nombre }),
    });
    status = r.respuesta.status;
    datos = r.datos;
  } catch {
    datos.mensaje = sinRed()
      ? tx('resultado.sinRedEmitir')
      : tx('resultado.servidorEmitir');
  }
  await completarCarga(inicio);
  // Emitir no se puede deshacer: queda pendiente y solo se reintenta cuando la persona lo pide.
  if (status === 0 && sinRed()) {
    accionSinRed(emitir, {
      id: 'emitir-certificado',
      texto: tx('resultado.pendienteEmitir'),
      reintentar: () => (modalNombreAbierto() ? emitir.click() : obtener.click()),
    });
    $<HTMLElement>('[data-emitir-error-texto]').textContent = datos.mensaje ?? '';
    emitirError.hidden = false;
    return;
  }
  quitarPendiente('emitir-certificado');
  if (status === 201 && datos.destino) {
    retroalimentar(emitir, 'exito');
    await esperar(ESPERA_EXITO_MS);
    window.location.assign(datos.destino);
    return;
  }
  const texto = datos.mensaje ?? tx('resultado.noEmitido');
  $<HTMLElement>('[data-emitir-error-texto]').textContent = texto;
  emitirError.hidden = false;
  retroalimentar(emitir, 'error', texto);
});

reintentar.addEventListener('click', async () => {
  if (estaOcupado(reintentar)) return;
  procesar(reintentar);
  if (await cargar(true)) enfocar($<HTMLElement>('[data-titulo-pagina]'));
});

reconectar.addEventListener('click', async () => {
  if (estaOcupado(reconectar)) return;
  procesar(reconectar);
  if (await cargarCertificado(true)) enfocar(accionCertificado.hidden ? accionPrincipal : obtener);
});

void cargar();
