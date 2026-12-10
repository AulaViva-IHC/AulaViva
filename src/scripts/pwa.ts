// PWA en la página (lo carga Publico.astro en todas las pantallas). El service worker está en src/pwa/sw.js.
//   - Registra /sw.js (solo en producción: en `npm run dev` no hay service worker).
//   - "Hay una nueva versión" (AvisoVersion.astro) cuando hay un service worker nuevo esperando.
//   - "Instalar app" (BotonInstalar.astro) con beforeinstallprompt; en iPhone/iPad, la nota de Safari. El aviso
//     flotante sale una vez por dispositivo tras la primera interacción; la opción [data-instalar-opcion] de los
//     menús (cuenta y menú móvil público) queda visible mientras se pueda instalar.
//   - Cola de avance: encolarAvance() / clasesPendientes() hablan con el service worker, que guarda la cola en
//     IndexedDB y la envía al volver la red (Background Sync o, si no existe, el evento online / abrir la app).
//   - Cerrar sesión: antes de enviar el formulario borra cachés, IndexedDB y lo guardado de la cuenta en el
//     dispositivo (con un límite de LIMITE_LIMPIEZA_MS; si falla, la sesión se cierra igual).
import { retroalimentar } from './multimodal';
import { tx } from './textos';

export const EVENTO_SINCRONIZADO = 'pwa:sincronizado';
export interface DetalleSincronizado {
  enviados: number;
  restantes: number;
}

const LIMITE_LIMPIEZA_MS = 1500;
const LIMITE_MENSAJE_MS = 3000;
// Lo de la cuenta que queda en el dispositivo (no las preferencias: tema, idioma, atajos de teclado).
const PRIVADO_LOCAL = ['aulaviva:evaluacion:', 'aulaviva:busquedas', 'aulaviva:borradorCurso'];
const PRIVADO_SESION = ['aulaviva:conservar:'];

const soportado = 'serviceWorker' in navigator;

/** Habla con el service worker que controla la página. null si no hay (dev, primera visita) o no responde. */
function mensaje<T>(datos: unknown): Promise<T | null> {
  const sw = soportado ? navigator.serviceWorker.controller : null;
  if (!sw) return Promise.resolve(null);
  return new Promise((resolver) => {
    const canal = new MessageChannel();
    const tiempo = window.setTimeout(() => resolver(null), LIMITE_MENSAJE_MS);
    canal.port1.onmessage = (e) => {
      window.clearTimeout(tiempo);
      resolver(e.data as T);
    };
    sw.postMessage(datos, [canal.port2]);
  });
}

// ─── Cola de avance ─────────────────────────────────────────────────
/** Deja "Marcar como completada" en la cola del dispositivo. false si no se pudo (sin service worker). */
export async function encolarAvance(clase: number, video?: { duracion: number; tramos: [number, number][] }): Promise<boolean> {
  const r = await mensaje<{ ok: boolean }>({ tipo: 'encolar', clase, video });
  return r?.ok === true;
}

/** Ids de las clases que esperan en la cola de esta cuenta. */
export async function clasesPendientes(): Promise<number[]> {
  const r = await mensaje<{ clases: number[] }>({ tipo: 'pendientes' });
  return r?.clases ?? [];
}

/** Pide al service worker que envíe la cola (sin Background Sync, o al abrir la app con red). */
function sincronizar(): void {
  if (navigator.onLine) navigator.serviceWorker?.controller?.postMessage({ tipo: 'sincronizar' });
}

// ─── Cerrar sesión: borrar lo de la cuenta ──────────────────────────
function borrarClaves(almacen: Storage, prefijos: string[]): void {
  try {
    for (const clave of Object.keys(almacen)) if (prefijos.some((p) => clave.startsWith(p))) almacen.removeItem(clave);
  } catch {
    /* sin almacenamiento */
  }
}

async function borrarDeLaCuenta(): Promise<void> {
  borrarClaves(localStorage, PRIVADO_LOCAL);
  borrarClaves(sessionStorage, PRIVADO_SESION);
  const tareas: Promise<unknown>[] = [mensaje({ tipo: 'olvidar' })];
  if ('caches' in window) {
    tareas.push(
      caches.keys().then((nombres) =>
        Promise.all(nombres.filter((n) => n.startsWith('av-paginas-') || n.startsWith('av-datos-') || n.startsWith('av-miniaturas-')).map((n) => caches.delete(n))),
      ),
    );
  }
  await Promise.allSettled(tareas);
}

function prepararCierreDeSesion(): void {
  // En captura: los scripts de cada menú siguen poniendo "Cerrando sesión…"; aquí solo se retrasa el envío.
  document.addEventListener(
    'submit',
    (e) => {
      const form = e.target as HTMLFormElement;
      if (!(form instanceof HTMLFormElement) || form.getAttribute('action') !== '/api/logout' || form.dataset.limpio) return;
      e.preventDefault();
      form.dataset.limpio = '1';
      const limite = new Promise((r) => window.setTimeout(r, LIMITE_LIMPIEZA_MS));
      void Promise.race([borrarDeLaCuenta().catch(() => undefined), limite]).finally(() => form.submit());
    },
    true,
  );
}

// ─── Nueva versión ──────────────────────────────────────────────────
function avisarVersion(esperando: ServiceWorker): void {
  const aviso = document.querySelector<HTMLElement>('[data-aviso-version]');
  if (!aviso) return;
  aviso.hidden = false;
  const boton = aviso.querySelector<HTMLButtonElement>('[data-actualizar]')!;
  boton.onclick = () => {
    if (boton.getAttribute('aria-busy') === 'true') return;
    boton.setAttribute('aria-busy', 'true');
    const texto = boton.querySelector<HTMLElement>('[data-actualizar-texto]');
    if (texto && boton.dataset.textoActualizando) texto.textContent = boton.dataset.textoActualizando;
    esperando.postMessage({ tipo: 'activar' });
  };
}

async function registrar(): Promise<void> {
  const registro = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
  const vigilar = (sw: ServiceWorker | null) => {
    if (!sw) return;
    const revisar = () => {
      // "installed" con un controlador ya activo = versión nueva esperando (la primera instalación no avisa).
      if (sw.state === 'installed' && navigator.serviceWorker.controller) avisarVersion(sw);
    };
    revisar();
    sw.addEventListener('statechange', revisar);
  };
  vigilar(registro.waiting);
  registro.addEventListener('updatefound', () => vigilar(registro.installing));

  // La versión nueva tomó el control (después de "Actualizar"): recargar una sola vez.
  let recargando = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (recargando || !document.querySelector('[data-actualizar][aria-busy="true"]')) return;
    recargando = true;
    window.location.reload();
  });
}

// ─── Instalar ───────────────────────────────────────────────────────
interface EventoInstalar extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const instalada = () =>
  window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
const esIos = () =>
  /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1);

// Preferencias del dispositivo (no datos de la cuenta: cerrar sesión no las borra).
/** "Ahora no": el aviso flotante no vuelve a salir en este dispositivo (la opción de los menús sigue). */
const CLAVE_AHORA_NO = 'aulaviva:instalarAhoraNo';
/** El aviso flotante ya se mostró una vez en este dispositivo: no se repite en otras páginas. */
const CLAVE_OFRECIDO = 'aulaviva:instalarOfrecido';
/** Espera tras la primera interacción antes de mostrar el aviso (si el clic navega, no llega a salir). */
const ESPERA_AVISO_MS = 1200;

function leer(clave: string): boolean {
  try {
    return localStorage.getItem(clave) !== null;
  } catch {
    return false;
  }
}
function anotar(clave: string): void {
  try {
    localStorage.setItem(clave, String(Date.now()));
  } catch {
    /* sin almacenamiento: vale solo para esta página */
  }
}

function prepararInstalar(): void {
  const grupo = document.querySelector<HTMLElement>('[data-instalar]');
  if (!grupo || instalada()) return;
  const boton = grupo.querySelector<HTMLButtonElement>('[data-instalar-boton]')!;
  const ocultarBoton = grupo.querySelector<HTMLButtonElement>('[data-instalar-ocultar]')!;
  const ios = grupo.querySelector<HTMLElement>('[data-instalar-ios]')!;
  let aplazado: EventoInstalar | null = null;
  let interactuo = false;
  let pendiente = false;

  // Opción "Instalar app" de los menús (cuenta y menú móvil público): visible solo si se puede instalar.
  const opciones = () => document.querySelectorAll<HTMLElement>('[data-instalar-opcion]');
  const instalable = () => !instalada() && (aplazado !== null || esIos());
  const pintarOpciones = () => {
    for (const o of opciones()) o.hidden = !instalable();
  };

  // Aviso flotante: una sola vez por dispositivo, después de la primera interacción, nunca tras "Ahora no".
  const mostrarAviso = () => {
    if (!instalable() || leer(CLAVE_AHORA_NO) || leer(CLAVE_OFRECIDO)) return;
    grupo.hidden = false;
    anotar(CLAVE_OFRECIDO);
  };
  const intentarAviso = () => {
    if (!interactuo || pendiente || !instalable()) return;
    pendiente = true;
    window.setTimeout(mostrarAviso, ESPERA_AVISO_MS);
  };
  const alInteractuar = () => {
    interactuo = true;
    window.removeEventListener('pointerdown', alInteractuar, true);
    window.removeEventListener('keydown', alInteractuar, true);
    intentarAviso();
  };
  window.addEventListener('pointerdown', alInteractuar, true);
  window.addEventListener('keydown', alInteractuar, true);

  const cerrarIos = (enfocar: boolean) => {
    ios.hidden = true;
    boton.setAttribute('aria-expanded', 'false');
    if (enfocar) boton.focus();
  };
  const abrirIos = () => {
    grupo.hidden = false;
    ios.hidden = false;
    boton.setAttribute('aria-expanded', 'true');
    ios.querySelector<HTMLElement>('[data-instalar-cerrar]')?.focus();
  };

  /** Lo que hacen el botón del aviso y la opción de los menús. */
  const instalar = async (): Promise<void> => {
    if (aplazado) {
      const evento = aplazado;
      aplazado = null;
      pintarOpciones();
      await evento.prompt();
      const { outcome } = await evento.userChoice;
      if (outcome === 'accepted') grupo.hidden = true;
      return;
    }
    if (esIos()) {
      if (ios.hidden) abrirIos();
      else cerrarIos(true);
    }
  };

  boton.addEventListener('click', () => void instalar());
  document.addEventListener('click', (e) => {
    if ((e.target as Element | null)?.closest?.('[data-instalar-accion]')) void instalar();
  });
  ocultarBoton.addEventListener('click', () => {
    anotar(CLAVE_AHORA_NO);
    grupo.hidden = true;
  });
  ios.querySelector('[data-instalar-cerrar]')?.addEventListener('click', () => cerrarIos(true));
  grupo.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !ios.hidden) cerrarIos(true);
  });
  grupo.addEventListener('focusout', (e) => {
    if (!ios.hidden && !grupo.contains(e.relatedTarget as Node | null)) cerrarIos(false);
  });

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // el navegador no muestra su propia barra: la persona usa "Instalar app"
    aplazado = e as EventoInstalar;
    pintarOpciones();
    intentarAviso();
  });
  window.addEventListener('appinstalled', () => {
    aplazado = null;
    grupo.hidden = true;
    pintarOpciones();
    retroalimentar(null, 'exito', tx('pwa.instalada'));
  });
  // Safari de iOS no avisa: la nota se ofrece siempre que no esté instalada.
  if (esIos()) {
    boton.setAttribute('aria-expanded', 'false');
    boton.setAttribute('aria-controls', ios.id);
    pintarOpciones();
    intentarAviso();
  }
}

// ─── Inicio (una vez por documento) ─────────────────────────────────
const html = document.documentElement;
if (!html.dataset.pwa) {
  html.dataset.pwa = '1';
  prepararCierreDeSesion();
  prepararInstalar();
  if (soportado && import.meta.env.PROD) {
    void registrar().catch(() => undefined);
    navigator.serviceWorker.addEventListener('message', (e) => {
      const datos = e.data as { tipo?: string } & DetalleSincronizado;
      if (datos?.tipo === 'sincronizado') {
        document.dispatchEvent(new CustomEvent<DetalleSincronizado>(EVENTO_SINCRONIZADO, { detail: { enviados: datos.enviados, restantes: datos.restantes } }));
      }
    });
    window.addEventListener('online', sincronizar);
    // Al abrir la app con red: lo que quedó en la cola de otra visita se envía ya.
    void navigator.serviceWorker.ready.then(() => sincronizar());
  }
}
