// Mis certificados con los 5 estados reales (ver el comentario de src/pages/certificados.astro).
//   /api/certificados → obtenidos (con el QR en SVG generado en el servidor)
//   /api/mis-cursos   → "En progreso" (aparte: si falla, parcial con "Reconectar")
// Acciones del certificado elegido:
//   Descargar PDF  (BotonMultimodal completo: "Generando PDF…" → "¡Descargado!", o error con qué hacer)
//   Copiar enlace  (éxito suave; si el navegador no deja copiar, muestra el enlace seleccionado)
//   Verificar      (abre /verificar?codigo=…)
import { ponerEstado, estaOcupado } from './boton';
import { iniciarProgreso, procesar, retroalimentar } from './multimodal';
import { $, $$, anunciar, completarCarga, enfocar, ESPERA_EXITO_MS, esperar, pedirJSON, plantilla, simulacion } from './util';
import { tx } from './textos';

interface Cert {
  codigo: string;
  nombre: string;
  estado: 'valido' | 'anulado';
  emitido: string;
  anulado: string | null;
  emitidoUI: string;
  anuladoUI: string | null;
  /** "Básico · Diseño · 1 hora académica · Nota final 20/20": en el documento (español) y en la pantalla. */
  datos: string;
  datosUI: string;
  curso: { titulo: string; horas: number; color: string; icono: string; slug: string; categoria: string };
  enlace: string;
  qr: string;
}
interface EnCurso {
  tituloLang?: string;
  titulo: string;
  porcentaje: number;
  completadas: number;
  total: number;
  sinIntentos?: boolean;
  moduloPendiente?: { id: number; numero: number } | null;
  /** Nombre de la categoría ya traducido (/api/mis-cursos). */
  categoria: string;
  color: string;
  accion: { href: string };
}

const simular = simulacion();
const sufijo = simular ? `?simular=${simular}` : '';
const raiz = $<HTMLElement>('[data-certificados]');
const contenido = $<HTMLElement>('[data-region="contenido"]', raiz);
const error = $<HTMLElement>('[data-region="error"]', raiz);
const reintentar = $<HTMLElement>('[data-accion="reintentar"]', error);
const anuncio = $<HTMLElement>('[data-anuncio-certificados]');

const listaObtenidos = $<HTMLUListElement>('[data-obtenidos]', raiz);
const listaProgreso = $<HTMLUListElement>('[data-progreso]', raiz);
const progresoError = $<HTMLElement>('[data-progreso-error]', raiz);
const reconectar = $<HTMLElement>('[data-accion="reconectar"]', progresoError);
const vista = $<HTMLElement>('[data-vista]', raiz);
const vistaCargando = $<HTMLElement>('[data-vista-cargando]', raiz);
const vistaVacia = $<HTMLElement>('[data-vista-vacia]', raiz);
const descargar = $<HTMLButtonElement>('[data-descargar]', raiz);
const copiar = $<HTMLButtonElement>('[data-copiar]', raiz);
const verificar = $<HTMLAnchorElement>('[data-verificar]', raiz);
const accionError = $<HTMLElement>('[data-accion-error]', raiz);
const copiarManual = $<HTMLElement>('[data-copiar-manual]', raiz);

let certificados: Cert[] = [];
let elegido: Cert | null = null;

function mostrar(region: 'contenido' | 'error'): void {
  contenido.hidden = region !== 'contenido';
  error.hidden = region !== 'error';
}

// ─── Vista del certificado ──────────────────────────────────────────
function elegir(c: Cert, enfocarVista = false): void {
  elegido = c;
  for (const b of $$<HTMLButtonElement>('[data-elegir]', listaObtenidos)) {
    b.setAttribute('aria-pressed', String(b.dataset.codigo === c.codigo));
  }
  $<HTMLElement>('[data-c-nombre]', vista).textContent = c.nombre;
  $<HTMLElement>('[data-c-curso]', vista).textContent = c.curso.titulo;
  $<HTMLElement>('[data-c-datos]', vista).textContent = c.datos;
  $<HTMLElement>('[data-c-fecha]', vista).textContent = c.emitido;
  $<HTMLElement>('[data-c-codigo]', vista).textContent = c.codigo;
  ajustarHoja();
  const qr = $<HTMLElement>('[data-c-qr]', vista);
  qr.innerHTML = c.qr; // SVG generado en nuestro servidor con la librería qrcode
  qr.setAttribute('aria-label', tx('certificados.qr', { codigo: c.codigo }));
  $<HTMLElement>('[data-c-anulado]', vista).hidden = c.estado !== 'anulado';
  const avisoAnulado = $<HTMLElement>('[data-vista-anulado]', vista);
  avisoAnulado.hidden = c.estado !== 'anulado';
  $<HTMLElement>('[data-vista-anulado-texto]', vista).textContent = tx('certificados.anuladoTexto', { fecha: c.anuladoUI ?? '' });
  $<HTMLElement>('[data-c-descripcion]', vista).textContent =
    tx(c.estado === 'anulado' ? 'certificados.descripcionAnulado' : 'certificados.descripcion', { curso: c.curso.titulo, datos: c.datosUI, nombre: c.nombre, fecha: c.emitidoUI, codigo: c.codigo });
  verificar.href = `/verificar?codigo=${c.codigo}`;
  accionError.hidden = true;
  copiarManual.hidden = true;
  for (const b of [descargar, copiar]) ponerEstado(b, 'normal');
  if (!simular) {
    const u = new URL(window.location.href);
    u.searchParams.set('codigo', c.codigo);
    history.replaceState(null, '', u);
  }
  if (enfocarVista) {
    anunciar(anuncio, tx('certificados.mostrando', { curso: c.curso.titulo }));
    enfocar($<HTMLElement>('#vista-titulo'));
  }
}

// Nombre y curso van en una línea, como en el PDF: si no caben, se achican (hasta un mínimo) en vez de partirse.
// En < 600 px la hoja apila su contenido y el texto parte línea con su tamaño de móvil.
const AJUSTES: [string, number, number][] = [
  ['[data-c-nombre]', 4.038, 2.138], // 34 pt → 18 pt (en cqw = pt ÷ 8,42)
  ['[data-c-curso]', 2.613, 1.544], // 22 pt → 13 pt
];
const movil = window.matchMedia('(max-width: 599.98px)');
function ajustarHoja(): void {
  for (const [selector, tam, min] of AJUSTES) {
    const el = $<HTMLElement>(selector, vista);
    el.style.fontSize = '';
    if (movil.matches || vista.hidden) continue;
    let s = tam;
    while (s > min && el.scrollWidth > el.clientWidth + 1) {
      s = Math.max(min, s - 0.06);
      el.style.fontSize = `${s}cqw`;
    }
  }
}
movil.addEventListener('change', ajustarHoja);
void document.fonts?.ready.then(ajustarHoja);

function filaObtenido(c: Cert): DocumentFragment {
  const t = plantilla('obtenido');
  const b = $<HTMLButtonElement>('[data-elegir]', t);
  b.dataset.codigo = c.codigo;
  const icono = $<HTMLElement>('[data-icono]', t);
  icono.style.background = c.curso.color;
  icono.append(plantilla(`icono-${c.curso.icono}`));
  $<HTMLElement>('[data-titulo]', t).textContent = c.curso.titulo;
  $<HTMLElement>('[data-fecha]', t).textContent = c.emitidoUI;
  // Nunca solo color: el icono lleva el color de la categoría y aquí se nombra
  $<HTMLElement>('[data-categoria-nombre]', t).textContent = `${tx('catalogo.categoria')}: ${tx(`catalogo.categorias.${c.curso.categoria}`)}`;
  $<HTMLElement>('[data-estado]', t).append(plantilla(c.estado === 'valido' ? 'valido' : 'anulado'));
  b.addEventListener('click', () => elegir(c, true));
  return t;
}

// ─── En progreso ────────────────────────────────────────────────────
function falta(c: EnCurso): string {
  if (c.sinIntentos) return tx('certificados.sinIntentos');
  if (c.moduloPendiente) return tx('certificados.faltaModulo', { n: c.moduloPendiente.numero });
  if (c.completadas >= c.total) return tx('certificados.faltaEvaluacion');
  const n = c.total - c.completadas;
  return n === 1 ? tx('certificados.faltaUna') : tx('certificados.faltan', { n });
}

async function cargarProgreso(reintento = false): Promise<boolean> {
  if (simular === 'cargando') return false;
  const inicio = performance.now();
  try {
    // En /estados: "parcial" hace fallar solo esta parte; en los demás, esta parte carga normal.
    const sim = simular ? `?simular=${simular === 'parcial' ? 'error' : 'ideal'}` : '';
    const { respuesta, datos } = await pedirJSON<{ enCurso: EnCurso[] }>(`/api/mis-cursos${sim}`);
    if (!respuesta.ok) throw new Error('servidor');
    await completarCarga(inicio);
    if (reintento) {
      retroalimentar(reconectar, 'exito', tx('certificados.progresoCargado'));
      await esperar(ESPERA_EXITO_MS);
      ponerEstado(reconectar, 'normal');
    }
    progresoError.hidden = true;
    $<HTMLElement>('[data-progreso-titulo]').textContent = tx('certificados.enProgresoN', { n: datos.enCurso.length });
    listaProgreso.replaceChildren(
      ...datos.enCurso.map((c) => {
        const t = plantilla('progreso');
        $<HTMLAnchorElement>('[data-enlace]', t).href = c.accion.href;
        const titulo = $<HTMLElement>('[data-titulo]', t);
        titulo.textContent = c.titulo;
        if (c.tituloLang && c.tituloLang !== document.documentElement.lang) titulo.lang = c.tituloLang;
        $<HTMLElement>('[data-porcentaje]', t).textContent = `${c.porcentaje} %`;
        const barra = $<HTMLElement>('[data-barra]', t);
        barra.style.background = c.color;
        barra.dataset.ancho = `${c.porcentaje}%`;
        $<HTMLElement>('[data-falta]', t).textContent = falta(c);
        $<HTMLElement>('[data-categoria-nombre]', t).textContent = `${tx('catalogo.categoria')}: ${c.categoria}`;
        return t;
      }),
    );
    listaProgreso.hidden = datos.enCurso.length === 0;
    $<HTMLElement>('[data-progreso-vacio]').hidden = datos.enCurso.length > 0;
    for (const barra of $$<HTMLElement>('[data-barra]', listaProgreso)) {
      void barra.offsetWidth;
      barra.style.width = barra.dataset.ancho ?? '0%';
    }
    return true;
  } catch {
    await completarCarga(inicio);
    listaProgreso.hidden = true;
    progresoError.hidden = false;
    if (reintento) retroalimentar(reconectar, 'error', tx('certificados.siguen'));
    return false;
  }
}

// ─── Certificados ───────────────────────────────────────────────────
async function cargar(reintento = false): Promise<boolean> {
  raiz.setAttribute('aria-busy', 'true');
  // Firma de Progreso (Act. 14): carga automática → gotas solo si tarda más de 1 s, sin campanita al final.
  const progreso = reintento ? null : iniciarProgreso(raiz, { automatico: true, texto: tx('certificados.cargando') });
  if (simular === 'cargando') return new Promise(() => {});
  const inicio = performance.now();
  try {
    const { respuesta, datos } = await pedirJSON<{ certificados: Cert[] }>(
      `/api/certificados${simular === 'parcial' ? '?simular=ideal' : sufijo}`,
    );
    if (respuesta.status === 401) {
      window.location.assign('/login?volver=/certificados');
      return false;
    }
    if (!respuesta.ok) throw new Error('servidor');
    await completarCarga(inicio);
    if (reintento) {
      retroalimentar(reintentar, 'exito', tx('certificados.cargados'));
      await esperar(ESPERA_EXITO_MS);
      ponerEstado(reintentar, 'normal');
    }
    certificados = datos.certificados;
    mostrar('contenido');
    $<HTMLElement>('[data-obtenidos-titulo]').textContent = tx('certificados.obtenidosN', { n: certificados.length });
    listaObtenidos.replaceChildren(...certificados.map(filaObtenido));
    listaObtenidos.hidden = certificados.length === 0;
    // Un solo estado vacío: sin certificados se oculta la lista "Obtenidos" y queda la tarjeta grande de la derecha.
    $<HTMLElement>('[data-obtenidos-seccion]').hidden = certificados.length === 0;
    vistaCargando.hidden = true;
    if (certificados.length === 0) {
      vista.hidden = true;
      vistaVacia.hidden = false;
      anunciar(anuncio, tx('certificados.sinCertificados'));
      return true;
    }
    vistaVacia.hidden = true;
    vista.hidden = false;
    const pedido = new URL(window.location.href).searchParams.get('codigo');
    elegir(certificados.find((c) => c.codigo === pedido) ?? certificados[0]);
    anunciar(anuncio, certificados.length === 1 ? tx('certificados.tienesUno') : tx('certificados.tienes', { n: certificados.length }));
    return true;
  } catch {
    await completarCarga(inicio);
    mostrar('error');
    if (reintento) retroalimentar(reintentar, 'error', tx('certificados.siguenSinCargar'));
    else anunciar(anuncio, tx('certificados.errorAnuncio'));
    return false;
  } finally {
    progreso?.detener(); // el resultado ya se anuncia arriba
    raiz.setAttribute('aria-busy', 'false');
  }
}

// ─── Acciones ───────────────────────────────────────────────────────
function errorAccion(boton: HTMLElement, texto: string): void {
  $<HTMLElement>('[data-accion-error-texto]', accionError).textContent = texto;
  accionError.hidden = false;
  retroalimentar(boton, 'error', texto);
}

descargar.addEventListener('click', async () => {
  if (estaOcupado(descargar) || !elegido) return;
  procesar(descargar);
  accionError.hidden = true;
  const inicio = performance.now();
  try {
    if (!navigator.onLine) throw new Error('sin-conexion');
    const r = await fetch(`/api/certificados/${elegido.codigo}/pdf`, { signal: AbortSignal.timeout(20000) });
    if (!r.ok) {
      const datos = (await r.json().catch(() => ({}))) as { mensaje?: string };
      throw new Error(datos.mensaje ?? 'servidor');
    }
    const blob = await r.blob();
    await completarCarga(inicio);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `certificado-aulaviva-${elegido.codigo}.pdf`;
    document.body.append(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 10000);
    retroalimentar(descargar, 'exito', tx('certificados.pdfDescargado', { codigo: elegido.codigo }));
    await esperar(ESPERA_EXITO_MS * 2);
    ponerEstado(descargar, 'normal');
  } catch (e) {
    await completarCarga(inicio);
    const m = (e as Error).message;
    errorAccion(
      descargar,
      m === 'sin-conexion'
        ? tx('certificados.pdfSinRed')
        : m === 'servidor' || m.includes('aborted')
          ? tx('certificados.pdfError')
          : m,
    );
  }
});

copiar.addEventListener('click', async () => {
  if (estaOcupado(copiar) || !elegido) return;
  procesar(copiar);
  accionError.hidden = true;
  const inicio = performance.now();
  try {
    await navigator.clipboard.writeText(elegido.enlace);
    await completarCarga(inicio);
    copiarManual.hidden = true;
    retroalimentar(copiar, 'exito', tx('certificados.enlaceCopiado'));
    await esperar(ESPERA_EXITO_MS * 2);
    ponerEstado(copiar, 'normal');
  } catch {
    await completarCarga(inicio);
    // Sin permiso para el portapapeles: el enlace queda seleccionado para copiarlo a mano.
    const input = $<HTMLInputElement>('[data-enlace-manual]', copiarManual);
    input.value = elegido.enlace;
    copiarManual.hidden = false;
    retroalimentar(copiar, 'error', tx('certificados.noCopia'));
    input.focus();
    input.select();
  }
});

reintentar.addEventListener('click', async () => {
  if (estaOcupado(reintentar)) return;
  procesar(reintentar);
  if (await cargar(true)) {
    enfocar($<HTMLElement>('[data-titulo-pagina]'));
    void cargarProgreso();
  }
});

reconectar.addEventListener('click', async () => {
  if (estaOcupado(reconectar)) return;
  procesar(reconectar);
  if (await cargarProgreso(true)) enfocar($<HTMLElement>('[data-progreso-titulo]'));
});

void cargar();
void cargarProgreso();
