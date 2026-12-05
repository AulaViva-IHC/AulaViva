// Usuarios del administrador (ver el comentario de src/pages/admin/usuarios.astro).
// Búsqueda y paginación en el servidor: GET /api/admin/usuarios?q=&pagina= (20 por página, LIMIT/OFFSET).
// ?q= y ?pagina= quedan en la URL: al recargar o compartir se ve la misma página, y atrás/adelante del
// navegador recorren las páginas. Mientras llega una página, la tabla muestra filas skeleton.
import { ponerEstado, estaOcupado } from './boton';
import { iniciarProgreso, procesar, retroalimentar } from './multimodal';
import { $, anunciar, completarCarga, enfocar, ESPERA_EXITO_MS, esperar, pedirJSON, plantilla } from './util';
import { ofrecerDeshacer } from './deshacer';
import { escribirUrl, filasSkeleton, iniciarPaginacion, iniciarResumen, paginaDeUrl, pintarPaginacion, sufijos, tx } from './admin-util';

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
  pagina: number;
  paginas: number;
}

const COLUMNAS = 7;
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
      $<HTMLElement>('[data-cursos]', f).textContent = String(u.cursos);
      $<HTMLElement>('[data-aprobados]', f).textContent = String(u.aprobados);
      $<HTMLElement>('[data-certificados]', f).textContent = String(u.certificados);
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
}

/** Desactivar / Activar una cuenta (reversible: "Deshacer" 8 s). Desactivar cierra sus sesiones. */
async function cambiarEstado(b: HTMLButtonElement): Promise<void> {
  if (estaOcupado(b)) return;
  const id = Number(b.dataset.usuario);
  const nombre = b.dataset.nombre ?? '';
  const accion = b.dataset.accion as 'desactivar' | 'activar';
  procesar(b);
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
    retroalimentar(b, 'error', datos.mensaje ?? tx('usuarios.cambioFallo'));
    window.setTimeout(() => ponerEstado(b, 'normal'), 1500);
    return;
  }
  ponerEstado(b, 'normal');
  const fila = b.closest('tr')!;
  const activo = datos.activo ?? accion === 'activar';
  pintarEstado(fila, { id, nombre, activo });
  const aviso = tx(activo ? 'usuarios.activadoAviso' : 'usuarios.desactivadoAviso', { nombre });
  retroalimentar(null, 'exito-suave', aviso);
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
filas.addEventListener('click', (e) => {
  const b = (e.target as Element).closest<HTMLButtonElement>('[data-cambiar-estado]');
  if (b) void cambiarEstado(b);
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
    if (datos.total === 0 && !buscar.value.trim()) {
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

function limpiarBusqueda(boton: HTMLElement | null): void {
  window.clearTimeout(espera);
  buscar.value = '';
  pagina = 1;
  escribirUrl({ q: '', pagina });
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
