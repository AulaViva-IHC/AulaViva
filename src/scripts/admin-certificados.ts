// Certificados emitidos + Anular (ver el comentario de src/pages/admin/certificados.astro).
// Búsqueda, filtro y paginación en el servidor: GET /api/admin/certificados?q=&estado=&pagina= (20 por página).
// ?q=, ?estado= y ?pagina= quedan en la URL; atrás/adelante del navegador recorren las páginas.
// Mientras llega una página, la tabla muestra filas skeleton.
import { ponerEstado, estaOcupado } from './boton';
import { iniciarProgreso, procesar, retroalimentar } from './multimodal';
import { abrirModal, cerrarModal } from './modal';
import { accionSinRed, quitarPendiente, sinRed } from './conexion';
import { ofrecerDeshacer } from './deshacer';
import { limpiarError, mostrarError } from './campo';
import { $, $$, anunciar, completarCarga, enfocar, ESPERA_EXITO_MS, esperar, pedirJSON, plantilla } from './util';
import {
  confirmacionActiva,
  escribirUrl,
  filasSkeleton,
  iniciarPaginacion,
  iniciarResumen,
  paginaDeUrl,
  pintarPaginacion,
  sufijos,
  tx,
} from './admin-util';

interface Certificado {
  codigo: string;
  estudiante: string;
  curso: string;
  emitido: string;
  estado: 'valido' | 'anulado';
  motivo: string | null;
  anulado: string | null;
}
interface Respuesta {
  certificados: Certificado[];
  total: number;
  pagina: number;
  paginas: number;
  conteos: { todos: number; valido: number; anulado: number };
}

const COLUMNAS = 6;
const { principal, simular } = sufijos();
// Las escrituras en /estados no cambian nada (el servidor responde igual).
const sufijoEscritura = simular ? '?simular=ideal' : '';

const raiz = $<HTMLElement>('[data-certificados]');
const contenido = $<HTMLElement>('[data-region="contenido"]', raiz);
const vacio = $<HTMLElement>('[data-region="vacio"]', raiz);
const error = $<HTMLElement>('[data-region="error"]', raiz);
const reintentar = $<HTMLElement>('[data-accion="reintentar"]', error);
const envoltura = $<HTMLElement>('.tabla-adm__envoltura', raiz);
const filas = $<HTMLElement>('[data-filas]', raiz);
const caption = $<HTMLElement>('[data-caption]', raiz);
const buscar = $<HTMLInputElement>('#buscar-certificado', raiz);
const chips = $$<HTMLButtonElement>('[data-filtro]', raiz);
const sinResultados = $<HTMLElement>('[data-sin-resultados]', raiz);
const limpiar = $<HTMLElement>('[data-limpiar]', raiz);
const paginacion = $<HTMLElement>('[data-paginacion]', raiz);
const anuncio = $<HTMLElement>('[data-anuncio]');
const avisoFlotante = $<HTMLElement>('[data-aviso-flotante]');

// Modal de anulación
const descripcion = $<HTMLElement>('[data-modal-descripcion]');
const motivo = $<HTMLSelectElement>('#motivo-anulacion');
const confirmar = $<HTMLInputElement>('#confirmar-codigo');
const etiquetaConfirmar = $<HTMLLabelElement>('label[for="confirmar-codigo"]');
const coincide = $<HTMLElement>('[data-coincide]');
const casilla = $<HTMLInputElement>('[data-casilla]');
const faltan = $<HTMLElement>('[data-faltan]');
const anular = $<HTMLButtonElement>('[data-anular]');
const cancelar = $<HTMLElement>('[data-cancelar-anular]');
const dialogo = $<HTMLDialogElement>('#modal-anular');

/** Los certificados de la página que se ve. */
let certificados: Certificado[] = [];
let actual: Certificado | null = null;
let pagina = paginaDeUrl();
let pedidoActual = 0; // solo se pinta la respuesta del último pedido
let primeraCarga = true;

function leerFiltros(): void {
  const params = new URLSearchParams(window.location.search);
  filtro = ['valido', 'anulado'].includes(params.get('estado') ?? '') ? params.get('estado')! : '';
  buscar.value = params.get('q') ?? '';
}
let filtro = '';
leerFiltros();

function mostrar(region: 'contenido' | 'vacio' | 'error'): void {
  contenido.hidden = region !== 'contenido';
  vacio.hidden = region !== 'vacio';
  error.hidden = region !== 'error';
}

function pintar(datos: Respuesta): void {
  const q = buscar.value.trim();
  filas.replaceChildren(
    ...certificados.map((c) => {
      const f = plantilla('fila');
      const fila = $<HTMLTableRowElement>('tr', f);
      fila.dataset.codigoFila = c.codigo;
      if (c.estado === 'anulado') fila.classList.add('fila--anulada');
      $<HTMLElement>('[data-codigo]', f).textContent = c.codigo;
      $<HTMLElement>('[data-estudiante]', f).textContent = c.estudiante;
      $<HTMLElement>('[data-curso]', f).textContent = c.curso;
      $<HTMLElement>('[data-emitido]', f).textContent = c.emitido;
      $<HTMLElement>('[data-estado]', f).append(plantilla(c.estado));
      const accion = $<HTMLElement>('[data-accion]', f);
      if (c.estado === 'valido') {
        const boton = plantilla('anular');
        const b = $<HTMLButtonElement>('[data-abrir-anular]', boton);
        b.dataset.codigo = c.codigo;
        b.setAttribute('aria-label', tx('certificados.anularNombre', { codigo: c.codigo, estudiante: c.estudiante }));
        accion.append(boton);
      } else {
        const nota = document.createElement('span');
        nota.className = 'fila__motivo';
        nota.textContent = c.motivo ? tx('certificados.motivo', { motivo: c.motivo }) : '';
        accion.append(nota);
      }
      return f;
    }),
  );
  // Contadores de los chips: los calcula el servidor con la búsqueda aplicada
  for (const nodo of $$<HTMLElement>('[data-contar]', raiz)) {
    const estado = (nodo.dataset.contar || 'todos') as keyof Respuesta['conteos'];
    nodo.textContent = String(datos.conteos[estado] ?? 0);
  }
  for (const chip of chips) chip.setAttribute('aria-pressed', String(chip.dataset.filtro === filtro));
  const uno = datos.total === 1 ? 'Uno' : ''; // "1 certificado", no "1 certificados"
  const total = tx(`certificados.cargados${uno}`, { n: datos.total });
  const cuenta = q || filtro ? tx(`certificados.resultados${uno}`, { n: datos.total }) : total;
  caption.textContent = datos.paginas > 1 ? `${cuenta} ${tx('comun.paginaDe', { pagina: datos.pagina, paginas: datos.paginas })}.` : cuenta;
  pintarPaginacion(paginacion, datos, total.replace(/\.$/, ''));
  sinResultados.hidden = datos.total > 0;
  // Act. 23: el mensaje dice qué se buscó y qué hacer (revisar el código, buscar por nombre o limpiar).
  $<HTMLElement>('[data-sin-resultados-texto]', sinResultados).textContent = q
    ? tx('certificados.sinResultados', { q })
    : tx('certificados.sinResultadosFiltro', { filtro: tx(`certificados.${filtro === 'anulado' ? 'anulados' : 'validos'}`) });
  envoltura.hidden = datos.total === 0;
}

/** Pide la página `pagina` con la búsqueda y el filtro actuales. Devuelve true si cargó. */
async function cargar({ reintento = false, silencioso = false } = {}): Promise<boolean> {
  const id = ++pedidoActual;
  raiz.setAttribute('aria-busy', 'true');
  paginacion.dataset.ocupado = '1';
  if (!primeraCarga && !silencioso) filasSkeleton(filas, COLUMNAS);
  // Firma de Progreso (Act. 14): carga automática → gotas solo si tarda más de 1 s.
  const progreso =
    reintento || silencioso
      ? null
      : iniciarProgreso(raiz, { automatico: true, texto: primeraCarga ? tx('certificados.cargando') : tx('comun.cargandoPagina', { pagina }) });
  if (simular === 'cargando') return new Promise(() => {});
  const parametros = new URLSearchParams(principal.replace(/^\?/, ''));
  if (buscar.value.trim()) parametros.set('q', buscar.value.trim());
  if (filtro) parametros.set('estado', filtro);
  if (pagina > 1) parametros.set('pagina', String(pagina));
  const inicio = performance.now();
  try {
    const { respuesta, datos } = await pedirJSON<Respuesta>(`/api/admin/certificados?${parametros}`);
    if (id !== pedidoActual) return false;
    if (respuesta.status === 401 || respuesta.status === 403) {
      window.location.assign('/login?volver=/admin/certificados');
      return false;
    }
    if (!respuesta.ok) throw new Error('servidor');
    if (!silencioso) await completarCarga(inicio);
    if (id !== pedidoActual) return false;
    if (reintento) {
      retroalimentar(reintentar, 'exito', tx('certificados.cargados', { n: datos.total }));
      await esperar(ESPERA_EXITO_MS);
      ponerEstado(reintentar, 'normal');
    }
    // El servidor ajusta una página fuera de rango (→ la última): la URL lo refleja
    pagina = datos.pagina;
    escribirUrl({ pagina });
    certificados = datos.certificados;
    if (datos.conteos.todos === 0 && !buscar.value.trim()) {
      mostrar('vacio');
      anunciar(anuncio, tx('certificados.vacioAnuncio'));
      return true;
    }
    mostrar('contenido');
    pintar(datos);
    if (!silencioso) {
      // El caption ya dice la página ("40 certificados. Página 2 de 2."): es lo que se anuncia
      anunciar(anuncio, caption.textContent ?? '');
    }
    return true;
  } catch {
    if (id !== pedidoActual) return false;
    await completarCarga(inicio);
    mostrar('error');
    if (reintento) retroalimentar(reintentar, 'error', tx('certificados.errorSigue'));
    return false;
  } finally {
    if (id === pedidoActual) {
      progreso?.detener();
      raiz.setAttribute('aria-busy', 'false');
      delete paginacion.dataset.ocupado;
      primeraCarga = false;
    }
  }
}

// ─── Búsqueda y filtro (en el servidor; vuelven a la página 1 y se guardan en la URL) ───

let espera = 0;
buscar.addEventListener('input', () => {
  window.clearTimeout(espera);
  espera = window.setTimeout(() => {
    pagina = 1;
    escribirUrl({ q: buscar.value.trim(), pagina });
    void cargar();
  }, 300);
});
buscar.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && buscar.value) {
    e.preventDefault();
    limpiarBusqueda(null);
  }
});

for (const chip of chips) {
  chip.addEventListener('click', () => {
    filtro = chip.dataset.filtro ?? '';
    for (const c of chips) c.setAttribute('aria-pressed', String(c === chip));
    pagina = 1;
    escribirUrl({ estado: filtro, pagina });
    void cargar();
  });
}

function limpiarBusqueda(boton: HTMLElement | null): void {
  window.clearTimeout(espera);
  buscar.value = '';
  filtro = '';
  pagina = 1;
  escribirUrl({ q: '', estado: '', pagina });
  void cargar();
  retroalimentar(boton, 'cancelacion', tx('comun.busquedaQuitada'));
  buscar.focus();
}
limpiar.addEventListener('click', () => limpiarBusqueda(limpiar));

// ─── Paginación: "Anterior" / "Siguiente" y atrás/adelante del navegador ───
iniciarPaginacion(paginacion, (nueva) => {
  pagina = nueva;
  escribirUrl({ pagina }, true);
  envoltura.scrollIntoView({ block: 'nearest' });
  void cargar();
});
window.addEventListener('popstate', () => {
  pagina = paginaDeUrl();
  leerFiltros();
  void cargar();
});

// ─── Anular (confirmación activa) ───────────────────────────────────

const confirmacion = confirmacionActiva({
  boton: anular,
  etiqueta: $<HTMLElement>('[data-anular-texto]', anular),
  faltan,
  accion: tx('certificados.anular'),
  textoListo: tx('certificados.anularCertificado'),
  pendientes: () => {
    const lista: string[] = [];
    if (!motivo.value) lista.push(tx('certificados.faltaMotivo'));
    if (!actual || confirmar.value !== actual.codigo) lista.push(tx('certificados.faltaCodigo'));
    if (!casilla.checked) lista.push(tx('certificados.faltaCasilla'));
    return lista;
  },
});

function revisarCodigo(alSalir: boolean): void {
  if (!actual) return;
  // Mayúsculas automáticas y sin espacios (como en /verificar)
  const limpio = confirmar.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
  if (confirmar.value !== limpio) confirmar.value = limpio;
  const ok = limpio === actual.codigo;
  coincide.hidden = !ok;
  if (ok || !limpio) limpiarError(confirmar);
  else if (alSalir || limpio.length === actual.codigo.length) {
    // Validar al salir (o al completar los 10): decir qué hacer
    mostrarError(
      confirmar,
      limpio.length < actual.codigo.length
        ? tx('certificados.codigoFaltan', { n: actual.codigo.length - limpio.length })
        : tx('certificados.codigoNoCoincide', { codigo: actual.codigo }),
    );
  }
  confirmacion.actualizar();
}

filas.addEventListener('click', (e) => {
  const boton = (e.target as Element).closest<HTMLButtonElement>('[data-abrir-anular]');
  if (!boton) return;
  actual = certificados.find((c) => c.codigo === boton.dataset.codigo) ?? null;
  if (!actual) return;
  // Limpio cada vez: nada queda marcado de una anulación anterior
  descripcion.replaceChildren(...textoConNombres(tx('certificados.modalTexto'), { estudiante: actual.estudiante, curso: actual.curso }));
  etiquetaConfirmar.textContent = tx('certificados.codigoEtiqueta', { codigo: actual.codigo });
  motivo.value = '';
  confirmar.value = '';
  casilla.checked = false;
  coincide.hidden = true;
  limpiarError(confirmar);
  limpiarError(motivo);
  ponerEstado(anular, 'normal');
  confirmacion.reiniciar();
  confirmacion.actualizar();
  abrirModal('modal-anular', motivo);
});

/** "El certificado de {estudiante} en {curso}…" con los nombres en negrita (como en admin-06). */
function textoConNombres(plantillaTexto: string, valores: Record<string, string>): Node[] {
  return plantillaTexto.split(/(\{\w+\})/).map((parte) => {
    const nombre = parte.match(/^\{(\w+)\}$/)?.[1];
    if (!nombre || !(nombre in valores)) return document.createTextNode(parte);
    const fuerte = document.createElement('strong');
    fuerte.className = 'modal-nombre';
    fuerte.textContent = valores[nombre];
    return fuerte;
  });
}

motivo.addEventListener('change', () => {
  if (motivo.value) limpiarError(motivo);
  confirmacion.actualizar();
});
motivo.addEventListener('blur', () => {
  if (!motivo.value && dialogo.open) mostrarError(motivo, tx('certificados.motivoFalta'));
});
confirmar.addEventListener('input', () => revisarCodigo(false));
confirmar.addEventListener('blur', () => revisarCodigo(true));
casilla.addEventListener('change', () => confirmacion.actualizar());

cancelar.addEventListener('click', () => {
  if (estaOcupado(anular)) return;
  cerrarModal('modal-anular');
  retroalimentar(cancelar, 'cancelacion', tx('certificados.cancelado'));
});
dialogo.addEventListener('close', () => confirmacion.reiniciar());

anular.addEventListener('click', async () => {
  if (!actual || estaOcupado(anular)) return;
  if (anular.getAttribute('aria-disabled') === 'true' || !confirmacion.habilitado()) {
    // Aún no se puede: dice qué falta y lleva al primer campo pendiente
    confirmacion.actualizar();
    retroalimentar(anular, 'error', faltan.textContent || tx('certificados.errorAnular'));
    confirmacion.actualizar();
    (!motivo.value ? motivo : confirmar.value !== actual.codigo ? confirmar : casilla).focus();
    return;
  }
  procesar(anular);
  const codigo = actual.codigo;
  const inicio = performance.now();
  let respuesta: Response | null = null;
  let datos: { certificado?: Certificado; mensaje?: string; deshacer?: string | null } = {};
  try {
    ({ respuesta, datos } = await pedirJSON<{ certificado?: Certificado; mensaje?: string; deshacer?: string | null }>(`/api/admin/certificados${sufijoEscritura}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ codigo, motivo: motivo.value, confirmacion: confirmar.value }),
    }));
  } catch {
    respuesta = null;
  }
  await completarCarga(inicio);

  if (respuesta?.status === 401 || respuesta?.status === 403) {
    retroalimentar(anular, 'error', tx('comun.sesionTerminada'));
    window.setTimeout(() => window.location.assign('/login?volver=/admin/certificados'), 1500);
    return;
  }
  if (respuesta?.status === 409 && datos.certificado) {
    retroalimentar(anular, 'error', tx('certificados.yaAnulado'));
    await esperar(ESPERA_EXITO_MS);
    cerrarModal('modal-anular');
    await cargar({ silencioso: true });
    return;
  }
  // Act. 24: sin red, anular queda pendiente y solo se reintenta cuando la persona lo pide
  // (vuelve a pulsar "Anular", con la espera de 3 s de siempre). Si cierra el modal, se descarta.
  if (!respuesta && sinRed()) {
    accionSinRed(anular, {
      id: 'anular-certificado',
      texto: tx('certificados.pendienteAnular', { codigo }),
      reintentar: () => (document.getElementById('modal-anular') as HTMLDialogElement | null)?.open && anular.click(),
    });
    window.setTimeout(() => confirmacion.reiniciar(), 360);
    window.setTimeout(() => confirmacion.actualizar(), 380);
    return;
  }
  quitarPendiente('anular-certificado');
  if (!respuesta?.ok || !datos.certificado) {
    retroalimentar(
      anular,
      'error',
      respuesta?.status === 404 ? tx('certificados.noEncontrado') : respuesta ? tx('certificados.errorAnular') : tx('comun.sinConexion'),
    );
    window.setTimeout(() => confirmacion.reiniciar(), 360); // vuelve a pedir la espera de 3 s
    window.setTimeout(() => confirmacion.actualizar(), 380);
    return;
  }

  // Éxito: verde con check + campanita + vibración + anuncio, en el mismo instante (§5.8)
  const mensaje = tx('certificados.anuladoAnuncio', { codigo });
  retroalimentar(anular, 'exito', mensaje);
  await esperar(ESPERA_EXITO_MS);
  await cerrarModal('modal-anular'); // Act. 23: espera la salida antes de mover el foco
  // La página se vuelve a pedir (sin skeleton): con el filtro "Válidos" la fila sale; contadores al día
  await cargar({ silencioso: true });
  // Confirmación de 3 s antes (§5.3) y, después, "Deshacer" 8 s (control y libertad del usuario): vuelve a válido.
  if (datos.deshacer) {
    ofrecerDeshacer({
      texto: mensaje,
      token: datos.deshacer,
      textoDeshecho: tx('certificados.anulacionDeshecha', { codigo }),
      alDeshacer: async () => {
        await cargar({ silencioso: true });
      },
    });
  } else mostrarAvisoFlotante(mensaje);
  // El botón "Anular" de esa fila ya no existe: el foco va a su código, o al título si la fila salió del filtro
  enfocar(filas.querySelector<HTMLElement>(`[data-codigo-fila="${codigo}"] [data-codigo]`) ?? $<HTMLElement>('[data-titulo-pagina]'));
});

let ocultarAviso = 0;
function mostrarAvisoFlotante(texto: string): void {
  $<HTMLElement>('[data-aviso-texto]', avisoFlotante).textContent = texto;
  avisoFlotante.hidden = false;
  window.clearTimeout(ocultarAviso);
  ocultarAviso = window.setTimeout(() => (avisoFlotante.hidden = true), 5000);
}

reintentar.addEventListener('click', async () => {
  if (estaOcupado(reintentar)) return;
  procesar(reintentar);
  if (await cargar({ reintento: true })) enfocar($<HTMLElement>('[data-titulo-pagina]'));
});

iniciarResumen((r) => ({ validos: r.certificados.validos, anulados: r.certificados.anulados, inscripciones: r.inscripciones }));
void cargar();

// Act. 24: cerrar el modal descarta el "Anular" pendiente (la persona canceló).
document.getElementById('modal-anular')?.addEventListener('close', () => quitarPendiente('anular-certificado'));
