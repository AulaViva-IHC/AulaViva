// Usuarios del administrador (ver el comentario de src/pages/admin/usuarios.astro).
// Búsqueda y paginación en el servidor: GET /api/admin/usuarios?q=&pagina= (20 por página, LIMIT/OFFSET).
// ?q= y ?pagina= quedan en la URL: al recargar o compartir se ve la misma página, y atrás/adelante del
// navegador recorren las páginas. Mientras llega una página, la tabla muestra filas skeleton.
import { ponerEstado, estaOcupado } from './boton';
import { iniciarProgreso, procesar, retroalimentar } from './multimodal';
import { $, $$, anunciar, completarCarga, enfocar, ESPERA_EXITO_MS, esperar, pedirJSON, plantilla } from './util';
import { ofrecerDeshacer } from './deshacer';
import { abrirModal, cerrarModal } from './modal';
import { limpiarError, mostrarError } from './campo';
import { confirmacionActiva, escribirUrl, filasSkeleton, iniciarPaginacion, iniciarResumen, paginaDeUrl, pintarPaginacion, sufijos, tx } from './admin-util';

interface Usuario {
  id: number;
  nombre: string;
  correo: string;
  registrado: string;
  cursos: number;
  aprobados: number;
  certificados: number;
  ultimoAcceso: string | null;
  activo: boolean;
}
interface Respuesta {
  usuarios: Usuario[];
  total: number;
  conteos?: { todas: number; activas: number; desactivadas: number };
  pagina: number;
  paginas: number;
}

const COLUMNAS = 6;
const { principal, simular } = sufijos();
const raiz = $<HTMLElement>('[data-usuarios]');
const contenido = $<HTMLElement>('[data-region="contenido"]', raiz);
const vacio = $<HTMLElement>('[data-region="vacio"]', raiz);
const error = $<HTMLElement>('[data-region="error"]', raiz);
const reintentar = $<HTMLElement>('[data-accion="reintentar"]', error);
const envoltura = $<HTMLElement>('.tabla-adm__envoltura', raiz);
const filas = $<HTMLElement>('[data-filas]', raiz);
const caption = $<HTMLElement>('[data-caption]', raiz);
const buscar = $<HTMLInputElement>('#buscar-usuario', raiz);
const sinResultados = $<HTMLElement>('[data-sin-resultados]', raiz);
const limpiar = $<HTMLElement>('[data-limpiar]', raiz);
const paginacion = $<HTMLElement>('[data-paginacion]', raiz);
const anuncio = $<HTMLElement>('[data-anuncio]');
const orden = $<HTMLSelectElement>('#orden-usuarios', raiz);
const chipsEstado = $$<HTMLButtonElement>('[data-filtro-estado]', raiz);
const ORDENES = ['registro', 'acceso', 'aprobados'];
const ESTADOS = ['', 'activas', 'desactivadas'];
const enUrl = new URLSearchParams(window.location.search);
orden.value = ORDENES.includes(enUrl.get('orden') ?? '') ? enUrl.get('orden')! : 'registro';
let estado = ESTADOS.includes(enUrl.get('estado') ?? '') ? enUrl.get('estado')! : '';

let pagina = paginaDeUrl();
let pedidoActual = 0; // solo se pinta la respuesta del último pedido (si escribe rápido, las anteriores se descartan)
let primeraCarga = true;
buscar.value = new URLSearchParams(window.location.search).get('q') ?? '';

function mostrar(region: 'contenido' | 'vacio' | 'error'): void {
  contenido.hidden = region !== 'contenido';
  vacio.hidden = region !== 'vacio';
  error.hidden = region !== 'error';
}

function pintar(datos: Respuesta): void {
  const q = buscar.value.trim();
  filas.replaceChildren(
    ...datos.usuarios.map((u) => {
      const f = plantilla('fila');
      $<HTMLElement>('[data-nombre]', f).textContent = u.nombre;
      $<HTMLElement>('[data-correo]', f).textContent = u.correo;
      $<HTMLElement>('[data-registro]', f).textContent = u.registrado;
      $<HTMLElement>('[data-cursos]', f).textContent = tx('usuarios.nCursos', { n: u.cursos });
      $<HTMLElement>('[data-aprobados]', f).textContent = tx('usuarios.nAprobados', { n: u.aprobados });
      $<HTMLElement>('[data-certificados]', f).textContent = tx('usuarios.nCertificados', { n: u.certificados });
      $<HTMLElement>('[data-acceso]', f).textContent = u.ultimoAcceso ?? tx('comun.nunca');
      pintarEstado(f, u);
      return f;
    }),
  );
  const uno = datos.total === 1 ? 'Uno' : ''; // "1 estudiante", no "1 estudiantes"
  const total = tx(`usuarios.cargados${uno}`, { n: datos.total });
  const cuenta = q ? tx(`usuarios.resultados${uno}`, { n: datos.total, q }) : total;
  caption.textContent = datos.paginas > 1 ? `${cuenta} ${tx('comun.paginaDe', { pagina: datos.pagina, paginas: datos.paginas })}.` : cuenta;
  pintarPaginacion(paginacion, datos, total.replace(/\.$/, ''));
  sinResultados.hidden = datos.total > 0;
  $<HTMLElement>('[data-sin-resultados-texto]', sinResultados).textContent = tx('usuarios.sinResultados', { q });
  envoltura.hidden = datos.total === 0;
  if (datos.conteos) {
    for (const n of $$<HTMLElement>('[data-contar-estado]', raiz)) n.textContent = String(datos.conteos[n.dataset.contarEstado as 'todas'] ?? '');
  }
  for (const c of chipsEstado) c.setAttribute('aria-pressed', String((c.dataset.filtroEstado ?? '') === estado));
  if (datos.total === 0 && estado && !q) {
    const nombre = chipsEstado.find((c) => c.dataset.filtroEstado === estado)?.firstChild?.textContent?.trim() ?? '';
    $<HTMLElement>('[data-sin-resultados-texto]', sinResultados).textContent = tx('usuarios.filtroVacio', { filtro: nombre });
  }
}

/** Estado de la cuenta (insignia con texto) y el botón Desactivar / Activar de la fila. */
function pintarEstado(raizFila: ParentNode, u: Pick<Usuario, 'id' | 'nombre' | 'activo'>): void {
  $<HTMLElement>('[data-estado-activo]', raizFila).hidden = !u.activo;
  $<HTMLElement>('[data-estado-inactivo]', raizFila).hidden = u.activo;
  const b = $<HTMLButtonElement>('[data-cambiar-estado]', raizFila);
  b.dataset.usuario = String(u.id);
  b.dataset.nombre = u.nombre;
  b.dataset.accion = u.activo ? 'desactivar' : 'activar';
  b.textContent = u.activo ? tx('usuarios.desactivar') : tx('usuarios.activar');
  b.setAttribute('aria-label', tx(u.activo ? 'usuarios.desactivarEtiqueta' : 'usuarios.activarEtiqueta', { nombre: u.nombre }));
  const c = $<HTMLButtonElement>('[data-corregir-nombre]', raizFila);
  c.dataset.usuario = String(u.id);
  c.dataset.nombre = u.nombre;
  c.setAttribute('aria-label', tx('usuarios.corregirNombreEtiqueta', { nombre: u.nombre }));
}

// ═══ Corregir nombre (modal + "Deshacer" de 8 s) ═══════════════════
const campoNombre = $<HTMLInputElement>('#nombre-estudiante');
const guardarNombre = $<HTMLButtonElement>('[data-guardar-nombre]');
let corrigiendo: { id: number; nombre: string; boton: HTMLButtonElement } | null = null;

function abrirCorregir(b: HTMLButtonElement): void {
  corrigiendo = { id: Number(b.dataset.usuario), nombre: b.dataset.nombre ?? '', boton: b };
  campoNombre.value = corrigiendo.nombre;
  limpiarError(campoNombre);
  ponerEstado(guardarNombre, 'normal');
  abrirModal('modal-nombre', campoNombre);
}

function pintarNombre(id: number, nombre: string, activo?: boolean): void {
  const fila = filas.querySelector<HTMLElement>(`[data-corregir-nombre][data-usuario="${id}"]`)?.closest('tr');
  if (!fila) return;
  $<HTMLElement>('[data-nombre]', fila).textContent = nombre;
  const b = $<HTMLButtonElement>('[data-cambiar-estado]', fila);
  pintarEstado(fila, { id, nombre, activo: activo ?? b.dataset.accion === 'desactivar' });
}

async function enviarNombre(): Promise<void> {
  if (!corrigiendo || estaOcupado(guardarNombre)) return;
  const { id, nombre: anterior, boton } = corrigiendo;
  const nombre = campoNombre.value.trim().replace(/\s+/g, ' ');
  if (nombre === anterior) {
    void cerrarModal('modal-nombre');
    return;
  }
  procesar(guardarNombre);
  let r: { respuesta: Response; datos: { nombre?: string; deshacer?: string | null; mensaje?: string } } | null = null;
  try {
    r = await pedirJSON(`/api/admin/usuarios/nombre${principal}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ usuario: id, nombre }),
    });
  } catch {
    r = null;
  }
  if (!r || !r.respuesta.ok) {
    const mensaje = r?.datos.mensaje ?? tx('usuarios.nombreFallo');
    retroalimentar(guardarNombre, 'error', mensaje);
    if (r?.respuesta.status === 422) mostrarError(campoNombre, mensaje);
    window.setTimeout(() => ponerEstado(guardarNombre, 'normal'), 1500);
    return;
  }
  const nuevo = r.datos.nombre ?? nombre;
  retroalimentar(guardarNombre, 'exito');
  await esperar(ESPERA_EXITO_MS);
  await cerrarModal('modal-nombre');
  pintarNombre(id, nuevo);
  boton.focus();
  if (r.datos.deshacer) {
    ofrecerDeshacer({
      texto: tx('usuarios.nombreAviso', { nombre: nuevo }),
      token: r.datos.deshacer,
      textoDeshecho: tx('usuarios.nombreDeshecho', { nombre: anterior }),
      alDeshacer: () => pintarNombre(id, anterior),
    });
  }
}
guardarNombre.addEventListener('click', () => void enviarNombre());
$<HTMLFormElement>('[data-form-nombre]').addEventListener('submit', (e) => {
  e.preventDefault();
  void enviarNombre();
});
$<HTMLButtonElement>('[data-cancelar-nombre]').addEventListener('click', (e) => {
  void cerrarModal('modal-nombre');
  retroalimentar(e.currentTarget as HTMLButtonElement, 'cancelacion', tx('usuarios.nombreCancelado'));
});

/**
 * Desactivar / Activar una cuenta. Desactivar cierra sus sesiones: pide antes confirmación activa (casilla + 3 s,
 * en el modal) y después ofrece "Deshacer" 8 s, como Anular certificado. Activar no pide nada (solo "Deshacer").
 * «retro» es el botón que muestra el resultado: el de la fila (Activar) o el del modal (Desactivar).
 */
async function cambiarEstado(b: HTMLButtonElement, retro: HTMLButtonElement = b): Promise<void> {
  if (estaOcupado(retro)) return;
  const id = Number(b.dataset.usuario);
  const nombre = b.dataset.nombre ?? '';
  const accion = b.dataset.accion as 'desactivar' | 'activar';
  procesar(retro);
  let ok = false;
  let datos: { activo?: boolean; deshacer?: string | null; mensaje?: string } = {};
  try {
    const r = await pedirJSON<typeof datos>(`/api/admin/usuarios/estado${principal}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ usuario: id, accion }),
    });
    ok = r.respuesta.ok;
    datos = r.datos;
  } catch {
    datos.mensaje = tx('usuarios.cambioFallo');
  }
  if (!ok) {
    retroalimentar(retro, 'error', datos.mensaje ?? tx('usuarios.cambioFallo'));
    if (retro === b) window.setTimeout(() => ponerEstado(b, 'normal'), 1500);
    else {
      window.setTimeout(() => confirmacion.reiniciar(), 360); // vuelve a pedir la espera de 3 s
      window.setTimeout(() => confirmacion.actualizar(), 380);
    }
    return;
  }
  const fila = b.closest('tr')!;
  const activo = datos.activo ?? accion === 'activar';
  const aviso = tx(activo ? 'usuarios.activadoAviso' : 'usuarios.desactivadoAviso', { nombre });
  if (retro === b) {
    ponerEstado(b, 'normal');
    retroalimentar(null, 'exito-suave', aviso);
  } else {
    // Éxito en el botón del modal (verde + check + campanita + vibración + anuncio) y luego se cierra
    retroalimentar(retro, 'exito', aviso);
    await esperar(ESPERA_EXITO_MS);
    await cerrarModal('modal-desactivar');
  }
  pintarEstado(fila, { id, nombre, activo });
  b.focus();
  if (datos.deshacer) {
    ofrecerDeshacer({
      texto: aviso,
      token: datos.deshacer,
      textoDeshecho: tx(activo ? 'usuarios.activadoDeshecho' : 'usuarios.desactivadoDeshecho', { nombre }),
      alDeshacer: () => {
        if (fila.isConnected) pintarEstado(fila, { id, nombre, activo: !activo });
      },
    });
  }
}
// ═══ Confirmar Desactivar (casilla + 3 s) ═════════════════════════
const casillaDesactivar = $<HTMLInputElement>('[data-casilla-desactivar]');
const confirmarDesactivar = $<HTMLButtonElement>('[data-confirmar-desactivar]');
const cancelarDesactivar = $<HTMLButtonElement>('[data-cancelar-desactivar]');
const faltanDesactivar = $<HTMLElement>('[data-faltan-desactivar]');
let desactivando: HTMLButtonElement | null = null;

const confirmacion = confirmacionActiva({
  boton: confirmarDesactivar,
  etiqueta: $<HTMLElement>('[data-confirmar-desactivar-texto]', confirmarDesactivar),
  faltan: faltanDesactivar,
  accion: tx('usuarios.desactivar'),
  textoListo: tx('usuarios.desactivarCuenta'),
  pendientes: () => (casillaDesactivar.checked ? [] : [tx('usuarios.faltaCasilla')]),
});

function abrirDesactivar(b: HTMLButtonElement): void {
  desactivando = b;
  const nombre = b.dataset.nombre ?? '';
  // Limpio cada vez: nada queda marcado de la cuenta anterior
  $<HTMLElement>('[data-desactivar-descripcion]').textContent = tx('usuarios.modalDesactivarTexto', { nombre });
  $<HTMLElement>('[data-casilla-desactivar-texto]').textContent = tx('usuarios.casillaDesactivar', { nombre });
  casillaDesactivar.checked = false;
  ponerEstado(confirmarDesactivar, 'normal');
  confirmacion.reiniciar();
  confirmacion.actualizar();
  abrirModal('modal-desactivar', casillaDesactivar);
}

casillaDesactivar.addEventListener('change', () => confirmacion.actualizar());
$<HTMLFormElement>('[data-form-desactivar]').addEventListener('submit', (e) => e.preventDefault());
cancelarDesactivar.addEventListener('click', () => {
  if (estaOcupado(confirmarDesactivar)) return;
  void cerrarModal('modal-desactivar');
  retroalimentar(cancelarDesactivar, 'cancelacion', tx('usuarios.desactivarCancelado'));
  desactivando?.focus();
});
$<HTMLDialogElement>('#modal-desactivar').addEventListener('close', () => confirmacion.reiniciar());
confirmarDesactivar.addEventListener('click', () => {
  if (!desactivando || estaOcupado(confirmarDesactivar)) return;
  if (confirmarDesactivar.getAttribute('aria-disabled') === 'true' || !confirmacion.habilitado()) {
    // Aún no se puede: dice qué falta y lleva a la casilla
    confirmacion.actualizar();
    retroalimentar(confirmarDesactivar, 'error', faltanDesactivar.textContent || tx('usuarios.cambioFallo'));
    confirmacion.actualizar();
    if (!casillaDesactivar.checked) casillaDesactivar.focus();
    return;
  }
  void cambiarEstado(desactivando, confirmarDesactivar);
});

filas.addEventListener('click', (e) => {
  const b = (e.target as Element).closest<HTMLButtonElement>('[data-cambiar-estado]');
  if (b) {
    if (b.dataset.accion === 'desactivar') abrirDesactivar(b);
    else void cambiarEstado(b);
  }
  const c = (e.target as Element).closest<HTMLButtonElement>('[data-corregir-nombre]');
  if (c) abrirCorregir(c);
});

/** Pide la página `pagina` con la búsqueda actual. Devuelve true si cargó. */
async function cargar({ reintento = false } = {}): Promise<boolean> {
  const id = ++pedidoActual;
  raiz.setAttribute('aria-busy', 'true');
  paginacion.dataset.ocupado = '1';
  if (!primeraCarga) filasSkeleton(filas, COLUMNAS);
  const progreso = reintento ? null : iniciarProgreso(raiz, { automatico: true, texto: primeraCarga ? tx('usuarios.cargando') : tx('comun.cargandoPagina', { pagina }) });
  if (simular === 'cargando') return new Promise(() => {});
  const parametros = new URLSearchParams(principal.replace(/^\?/, ''));
  if (buscar.value.trim()) parametros.set('q', buscar.value.trim());
  if (pagina > 1) parametros.set('pagina', String(pagina));
  if (estado) parametros.set('estado', estado);
  if (orden.value !== 'registro') parametros.set('orden', orden.value);
  const inicio = performance.now();
  try {
    const { respuesta, datos } = await pedirJSON<Respuesta>(`/api/admin/usuarios?${parametros}`);
    if (id !== pedidoActual) return false;
    if (respuesta.status === 401 || respuesta.status === 403) {
      window.location.assign('/login?volver=/admin/usuarios');
      return false;
    }
    if (!respuesta.ok) throw new Error('servidor');
    await completarCarga(inicio);
    if (id !== pedidoActual) return false;
    if (reintento) {
      retroalimentar(reintentar, 'exito', tx('usuarios.cargados', { n: datos.total }));
      await esperar(ESPERA_EXITO_MS);
      ponerEstado(reintentar, 'normal');
    }
    // El servidor ajusta una página fuera de rango (p. ej. ?pagina=999 → la última): la URL lo refleja
    pagina = datos.pagina;
    escribirUrl({ pagina });
    if (datos.total === 0 && !buscar.value.trim() && !estado) {
      mostrar('vacio');
      anunciar(anuncio, tx('usuarios.vacioAnuncio'));
      return true;
    }
    mostrar('contenido');
    pintar(datos);
    // El caption ya dice la página ("1001 estudiantes. Página 3 de 51."): es lo que se anuncia
    anunciar(anuncio, caption.textContent ?? '');
    return true;
  } catch {
    if (id !== pedidoActual) return false;
    await completarCarga(inicio);
    mostrar('error');
    if (reintento) retroalimentar(reintentar, 'error', tx('usuarios.errorSigue'));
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

// ─── Búsqueda (en el servidor; vuelve a la página 1) ───────────────
let espera = 0;
buscar.addEventListener('input', () => {
  window.clearTimeout(espera);
  espera = window.setTimeout(() => {
    pagina = 1;
    escribirUrl({ q: buscar.value.trim(), pagina });
    void cargar();
  }, 300);
});

orden.addEventListener('change', () => {
  pagina = 1;
  escribirUrl({ orden: orden.value === 'registro' ? '' : orden.value, pagina });
  void cargar();
});
for (const chip of chipsEstado) {
  chip.addEventListener('click', () => {
    estado = chip.dataset.filtroEstado ?? '';
    pagina = 1;
    escribirUrl({ estado, pagina });
    void cargar();
  });
}

function limpiarBusqueda(boton: HTMLElement | null): void {
  window.clearTimeout(espera);
  buscar.value = '';
  estado = '';
  pagina = 1;
  escribirUrl({ q: '', estado: '', pagina });
  void cargar();
  retroalimentar(boton, 'cancelacion', tx('comun.busquedaQuitada'));
  buscar.focus();
}
buscar.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && buscar.value) {
    e.preventDefault();
    limpiarBusqueda(null);
  }
});
limpiar.addEventListener('click', () => limpiarBusqueda(limpiar));

// ─── Paginación: "Anterior" / "Siguiente" y atrás/adelante del navegador ───
iniciarPaginacion(paginacion, (nueva) => {
  pagina = nueva;
  escribirUrl({ pagina }, true);
  // La tabla vuelve a empezar arriba; el foco se queda en el botón pulsado
  envoltura.scrollIntoView({ block: 'nearest' });
  void cargar();
});
window.addEventListener('popstate', () => {
  pagina = paginaDeUrl();
  buscar.value = new URLSearchParams(window.location.search).get('q') ?? '';
  void cargar();
});

reintentar.addEventListener('click', async () => {
  if (estaOcupado(reintentar)) return;
  procesar(reintentar);
  if (await cargar({ reintento: true })) enfocar($<HTMLElement>('[data-titulo-pagina]'));
});

iniciarResumen((r) => ({ estudiantes: r.estudiantes, inscripciones: r.inscripciones, validos: r.certificados.validos }));
void cargar();
