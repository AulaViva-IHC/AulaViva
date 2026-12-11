// Utilidades de las pantallas del administrador (Fase 7).
//   tx(clave, vars) → texto del idioma elegido (Act. 17): lo pinta el servidor en
//                     <script type="application/json" id="textos-admin"> (ver src/pages/admin/_textos.ts).
//   cargarResumen() → la franja de resumen (GET /api/admin/panel) que llevan las 4 pantallas;
//                     si falla queda en parcial con "Reconectar" y el resto de la pantalla sigue.
//   Confirmación activa (CLAUDE.md §5.3): confirmacionActiva() cuenta 3 s antes de habilitar el botón.
//   Paginación en el servidor (Usuarios y Certificados): leerUrl(), escribirUrl(), iniciarPaginacion(),
//   pintarPaginacion() y filasSkeleton().
import { ponerEstado, estaOcupado } from './boton';
import { procesar, retroalimentar } from './multimodal';
import { $, completarCarga, ESPERA_EXITO_MS, esperar, pedirJSON, simulacion } from './util';
import { interpolar } from '../i18n';
import { idiomaUI } from './textos';

let textos: Record<string, string> | null = null;

export function tx(clave: string, variables: Record<string, string | number> = {}): string {
  textos ??= JSON.parse(document.getElementById('textos-admin')?.textContent ?? '{}') as Record<string, string>;
  // Misma interpolación que t(): variables y plurales ({n, plural, one {…} other {…}}) con Intl.PluralRules.
  return interpolar(textos[clave] ?? clave, variables, idiomaUI());
}

/** "a, b y c" para la lista de lo que falta. */
export function enumerar(partes: string[]): string {
  return partes.length < 2 ? (partes[0] ?? '') : `${partes.slice(0, -1).join(', ')} y ${partes.at(-1)}`;
}

/** Sin tildes ni mayúsculas: "Huamán" se encuentra escribiendo "huaman". */
export function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
}

/** Guarda filtros y búsqueda en la URL sin recargar (se conservan al volver). */
export function guardarEnUrl(valores: Record<string, string>): void {
  const url = new URL(window.location.href);
  for (const [clave, valor] of Object.entries(valores)) {
    if (valor) url.searchParams.set(clave, valor);
    else url.searchParams.delete(clave);
  }
  history.replaceState(null, '', url);
}

/** ?simular= para las APIs. En "parcial" la parte principal carga bien y la secundaria falla. */
export function sufijos(): { principal: string; secundaria: string; simular: string } {
  const simular = simulacion();
  if (!simular) return { principal: '', secundaria: '', simular };
  if (simular === 'parcial') return { principal: '?simular=ideal', secundaria: '?simular=error', simular };
  return { principal: `?simular=${simular}`, secundaria: '?simular=ideal', simular };
}

export interface Resumen {
  cursos: { publicados: number; programados: number; deshabilitados: number };
  estudiantes: number;
  inscripciones: number;
  certificados: { validos: number; anulados: number };
}

/**
 * Franja de resumen (región gris con 3 cifras). `[data-resumen]` contiene `[data-cifra="clave"]`
 * y un EstadoParcial oculto en `[data-resumen-parcial]`.
 */
export function iniciarResumen(cifras: (r: Resumen) => Record<string, number>): void {
  const raiz = document.querySelector<HTMLElement>('[data-resumen]');
  if (!raiz) return;
  const parcial = $<HTMLElement>('[data-resumen-parcial]', raiz);
  const lista = $<HTMLElement>('[data-resumen-cifras]', raiz);
  const reconectar = $<HTMLElement>('[data-accion="reconectar"]', parcial);

  async function cargar(reintento = false): Promise<void> {
    const { secundaria, simular } = sufijos();
    if (simular === 'cargando') return; // se queda con skeleton
    const inicio = performance.now();
    try {
      const { respuesta, datos } = await pedirJSON<{ resumen: Resumen }>(`/api/admin/panel${secundaria}`);
      if (!respuesta.ok) throw new Error('servidor');
      await completarCarga(inicio);
      if (reintento) {
        retroalimentar(reconectar, 'exito', tx('comun.resumenCargado'));
        await esperar(ESPERA_EXITO_MS);
        ponerEstado(reconectar, 'normal');
      }
      for (const [clave, valor] of Object.entries(cifras(datos.resumen))) {
        const nodo = raiz!.querySelector<HTMLElement>(`[data-cifra="${clave}"]`);
        if (nodo) {
          nodo.textContent = String(valor);
          nodo.classList.remove('skeleton');
        }
      }
      lista.hidden = false;
      parcial.hidden = true;
      raiz!.removeAttribute('aria-busy');
    } catch {
      await completarCarga(inicio);
      lista.hidden = true;
      parcial.hidden = false;
      raiz!.removeAttribute('aria-busy');
      if (reintento) retroalimentar(reconectar, 'error', tx('comun.resumenSigue'));
    }
  }

  reconectar.addEventListener('click', () => {
    if (estaOcupado(reconectar)) return;
    procesar(reconectar);
    void cargar(true);
  });
  void cargar();
}

/**
 * Confirmación activa de una acción irreversible (CLAUDE.md §5.3, admin-06 a admin-09):
 * mientras `listo()` sea falso el botón queda con aria-disabled (sigue enfocable) y `faltan`
 * dice qué falta; cuando todo está listo cuenta 3 s ("Anular en 3 s… 2 s… 1 s") y recién
 * entonces se habilita. Si algo deja de cumplirse, la cuenta vuelve a empezar.
 */
export function confirmacionActiva(opciones: {
  boton: HTMLElement;
  etiqueta: HTMLElement; // el texto visible del botón
  faltan: HTMLElement;
  accion: string; // "Anular"
  textoListo: string; // "Anular certificado"
  pendientes: () => string[];
}): { actualizar: () => void; reiniciar: () => void; habilitado: () => boolean } {
  const { boton, etiqueta, faltan, accion, textoListo, pendientes } = opciones;
  let temporizador = 0;
  let restante = 0;
  let listo = false;

  function pintar(): void {
    boton.setAttribute('aria-disabled', String(!listo));
    if (listo) {
      etiqueta.textContent = textoListo;
      faltan.textContent = '';
      faltan.dataset.listo = '';
    }
  }

  function parar(): void {
    window.clearInterval(temporizador);
    temporizador = 0;
  }

  function actualizar(): void {
    if (boton.dataset.estado === 'cargando' || boton.dataset.estado === 'exito') return;
    const lista = pendientes();
    if (lista.length) {
      parar();
      listo = false;
      etiqueta.textContent = accion;
      faltan.textContent = tx('comun.faltaParaHabilitar', { falta: enumerar(lista) });
      delete faltan.dataset.listo;
      pintar();
      return;
    }
    if (listo) {
      pintar();
      return;
    }
    if (temporizador) {
      boton.setAttribute('aria-disabled', 'true'); // sigue contando
      return;
    }
    // Todo listo: espera de 3 s con cuenta regresiva visible antes de habilitar.
    restante = 3;
    etiqueta.textContent = tx('comun.esperaSegundos', { accion, n: restante });
    faltan.textContent = '';
    delete faltan.dataset.listo;
    temporizador = window.setInterval(() => {
      restante -= 1;
      if (restante > 0) {
        etiqueta.textContent = tx('comun.esperaSegundos', { accion, n: restante });
        return;
      }
      parar();
      listo = true;
      pintar();
    }, 1000);
  }

  function reiniciar(): void {
    parar();
    listo = false;
    etiqueta.textContent = accion;
    pintar();
  }

  return { actualizar, reiniciar, habilitado: () => listo };
}

// ─── Paginación en el servidor (Usuarios y Certificados) ───────────

export interface EstadoPagina {
  pagina: number;
  paginas: number;
  total: number;
}

/** ?pagina= de la URL (1 si falta o no es un número). */
export function paginaDeUrl(): number {
  const n = Number(new URLSearchParams(window.location.search).get('pagina'));
  return Number.isInteger(n) && n > 1 ? n : 1;
}

/**
 * Guarda búsqueda, filtro y página en la URL (?q=&estado=&pagina=). La página 1 no se escribe.
 * `nuevaEntrada`: al cambiar de página se agrega al historial (atrás/adelante del navegador la recorren);
 * al escribir en el buscador se reemplaza (no se llena el historial con cada letra).
 */
export function escribirUrl(valores: Record<string, string | number>, nuevaEntrada = false): void {
  const url = new URL(window.location.href);
  for (const [clave, valor] of Object.entries(valores)) {
    const texto = clave === 'pagina' && Number(valor) <= 1 ? '' : String(valor);
    if (texto) url.searchParams.set(clave, texto);
    else url.searchParams.delete(clave);
  }
  if (url.href === window.location.href) return;
  if (nuevaEntrada) history.pushState(null, '', url);
  else history.replaceState(null, '', url);
}

/** "Anterior" / "Siguiente": en la primera o la última página quedan con aria-disabled (siguen enfocables). */
export function iniciarPaginacion(nav: HTMLElement, irA: (pagina: number) => void): void {
  const anterior = $<HTMLButtonElement>('[data-pagina-anterior]', nav);
  const siguiente = $<HTMLButtonElement>('[data-pagina-siguiente]', nav);
  const mover = (paso: number) => {
    const boton = paso < 0 ? anterior : siguiente;
    if (boton.getAttribute('aria-disabled') === 'true' || nav.dataset.ocupado) return;
    irA(Number(nav.dataset.pagina || 1) + paso);
  };
  anterior.addEventListener('click', () => mover(-1));
  siguiente.addEventListener('click', () => mover(1));
}

/** Pinta "Página X de Y · N …" y habilita o deshabilita los botones. Con una sola página se oculta. */
export function pintarPaginacion(nav: HTMLElement, estado: EstadoPagina, cuenta: string): void {
  nav.dataset.pagina = String(estado.pagina);
  nav.hidden = estado.total === 0 || estado.paginas <= 1;
  $<HTMLElement>('[data-pagina-estado]', nav).textContent =
    `${tx('comun.paginaDe', { pagina: estado.pagina, paginas: estado.paginas })} · ${cuenta}`;
  $<HTMLButtonElement>('[data-pagina-anterior]', nav).setAttribute('aria-disabled', String(estado.pagina <= 1));
  $<HTMLButtonElement>('[data-pagina-siguiente]', nav).setAttribute('aria-disabled', String(estado.pagina >= estado.paginas));
}

/** Mientras llega una página: la tabla muestra filas skeleton (ocultas para el lector; aria-busy en la región). */
export function filasSkeleton(cuerpo: HTMLElement, columnas: number, cantidad = 5): void {
  cuerpo.replaceChildren(
    ...Array.from({ length: cantidad }, () => {
      const tr = document.createElement('tr');
      tr.className = 'sk-fila';
      tr.setAttribute('aria-hidden', 'true');
      for (let i = 0; i < columnas; i++) {
        const td = document.createElement('td');
        const sk = document.createElement('span');
        sk.className = 'skeleton';
        td.append(sk);
        tr.append(td);
      }
      return tr;
    }),
  );
}
