// Service worker de AulaViva (PWA). Lo copia la integración src/pwa/integracion.mjs a dist/client/sw.js
// al terminar `npm run build`, reemplazando __VERSION__ y __PRECACHE__. En `npm run dev` no hay service worker.
//
// Cachés (el nombre lleva la versión: al activarse una versión nueva se borran las de las anteriores):
//   av-estaticos-<v>  app shell: CSS, JS, fuentes, íconos, manifest y /sin-red.   → cache-first
//   av-paginas-<v>    páginas HTML visitadas (máx. LIMITE_PAGINAS).                → network-first
//   av-datos-<v>      GET de datos: /api/cursos (stale-while-revalidate) y los      → network-first
//                     datos de la cuenta (/api/mis-cursos, /api/indice…; máx. LIMITE_DATOS)
//   av-miniaturas-<esquema>  miniaturas de YouTube de las tarjetas (i.ytimg.com/vi/<id>/mqdefault.jpg) que ya se
//                     vieron (máx. LIMITE_MINIATURAS). Sin la versión del build: no se pierden en cada build.  → cache-first
//                     Solo respuestas 200 con CORS (la <img> lleva crossorigin): ni opacas ni la imagen gris del 404.
// Nunca a caché: lo que no es GET, las respuestas con error o redirección, /evaluacion/*, /resultado/*,
// /admin/*, /api/admin/*, login/logout y cualquier API que no esté en la lista de datos.
//
// Cuentas: el servidor marca cada respuesta con X-AulaViva-Cuenta (huella opaca de la cuenta o "anonimo").
// El service worker recuerda la última cuenta que vio en la red; si cambia, borra páginas, datos y cola.
// Una respuesta guardada de otra cuenta nunca se sirve. Al iniciar o cerrar sesión también se borra todo.
//
// Cola de avance (IndexedDB "aulaviva", almacén "cola-avance", clave = id de la clase → sin duplicados):
// "Marcar como completada" sin red la deja aquí y se envía a POST /api/progreso al volver la red
// (Background Sync "avance" donde exista; si no, el evento online o la apertura de la app).
/* eslint-disable no-restricted-globals */
const VERSION = '__VERSION__';
// Esquema de las cachés: subirlo obliga a borrar todas las anteriores aunque la huella coincidiera
// (v2: usabilidad, evaluaciones por módulo, la cola de avance lleva lo visto del video;
//  v3: niveles reales, miniaturas de YouTube en las tarjetas y su caché;
//  v4: tema Daltonismo con la paleta Okabe-Ito y estados con ícono + texto).
const ESQUEMA = 'v4';
const PRECACHE = /* __PRECACHE__ */ [];

const ESTATICOS = `av-estaticos-${ESQUEMA}-${VERSION}`;
const PAGINAS = `av-paginas-${ESQUEMA}-${VERSION}`;
const DATOS = `av-datos-${ESQUEMA}-${VERSION}`;
const MINIATURAS = `av-miniaturas-${ESQUEMA}`;
const LIMITE_PAGINAS = 40;
const LIMITE_DATOS = 60;
const LIMITE_MINIATURAS = 60;
const SIN_RED = '/sin-red';
const CUENTA = 'X-AulaViva-Cuenta';

/** Páginas que van siempre a la red (sin conexión → /sin-red). */
const PAGINAS_SOLO_RED = ['/evaluacion', '/resultado', '/admin', '/estados', '/api'];
/** GET de datos públicos: se muestran al instante desde la caché y se actualizan detrás. */
const DATOS_SWR = ['/api/cursos'];
/** GET de datos de la cuenta: primero la red; sin conexión, lo último guardado de esa misma cuenta. */
const DATOS_RED_PRIMERO = ['/api/mis-cursos', '/api/indice', '/api/inicio', '/api/esta-semana', '/api/mi-avance', '/api/notificaciones', '/api/certificado-listo'];

/** Miniatura de un video de YouTube (la que pintan las tarjetas). */
const esMiniatura = (url) => url.origin === 'https://i.ytimg.com' && /^\/vi\/[\w-]{11}\/mqdefault\.jpg$/.test(url.pathname);

const empiezaCon = (ruta, prefijo) => ruta === prefijo || ruta.startsWith(prefijo + '/');
const esEstatico = (ruta) =>
  ruta.startsWith('/_astro/') || ruta.startsWith('/iconos/') || ruta === '/favicon.svg' || ruta === '/manifest.webmanifest' || ruta === SIN_RED;

// ─── IndexedDB: cuenta actual y cola de avance ─────────────────────
function abrirBase() {
  return new Promise((resolver, rechazar) => {
    const pedido = indexedDB.open('aulaviva', 1);
    pedido.onupgradeneeded = () => {
      const base = pedido.result;
      if (!base.objectStoreNames.contains('cola-avance')) base.createObjectStore('cola-avance', { keyPath: 'clase' });
      if (!base.objectStoreNames.contains('meta')) base.createObjectStore('meta');
    };
    pedido.onsuccess = () => {
      const base = pedido.result;
      base.onversionchange = () => base.close(); // la página puede borrar la base al cerrar sesión
      resolver(base);
    };
    pedido.onerror = () => rechazar(pedido.error);
  });
}

async function operacion(almacen, modo, accion) {
  const base = await abrirBase();
  try {
    return await new Promise((resolver, rechazar) => {
      const tx = base.transaction(almacen, modo);
      const resultado = accion(tx.objectStore(almacen));
      tx.oncomplete = () => resolver(resultado && 'result' in resultado ? resultado.result : undefined);
      tx.onerror = () => rechazar(tx.error);
      tx.onabort = () => rechazar(tx.error);
    });
  } finally {
    base.close();
  }
}

const leerCuenta = () => operacion('meta', 'readonly', (s) => s.get('cuenta')).catch(() => undefined);
const guardarCuenta = (cuenta) => operacion('meta', 'readwrite', (s) => s.put(cuenta, 'cuenta'));
const listarCola = () => operacion('cola-avance', 'readonly', (s) => s.getAll()).then((x) => x ?? []);
const quitarDeCola = (clase) => operacion('cola-avance', 'readwrite', (s) => s.delete(clase));

// ─── Borrar lo de la cuenta ─────────────────────────────────────────
async function borrarPrivado() {
  const nombres = await caches.keys();
  // Las miniaturas también: las de Mis cursos e Inicio dicen en qué cursos está inscrita la cuenta.
  const privadas = ['av-paginas-', 'av-datos-', 'av-miniaturas-'];
  await Promise.all(nombres.filter((n) => privadas.some((p) => n.startsWith(p))).map((n) => caches.delete(n)));
  await operacion('cola-avance', 'readwrite', (s) => s.clear()).catch(() => undefined);
}

/** La red dijo de qué cuenta es esta respuesta: si es otra, se borra lo guardado de la anterior. */
let cuentaEnMemoria;
async function anotarCuenta(respuesta) {
  const cuenta = respuesta.headers.get(CUENTA);
  if (!cuenta) return;
  if (cuentaEnMemoria === undefined) cuentaEnMemoria = await leerCuenta();
  if (cuenta === cuentaEnMemoria) return;
  if (cuentaEnMemoria !== undefined) await borrarPrivado();
  cuentaEnMemoria = cuenta;
  await guardarCuenta(cuenta);
}

async function olvidarCuenta() {
  cuentaEnMemoria = undefined;
  await borrarPrivado();
  await operacion('meta', 'readwrite', (s) => s.delete('cuenta')).catch(() => undefined);
}

/** Respuesta guardada solo si es de la cuenta que está usando el dispositivo. */
async function deEstaCuenta(respuesta) {
  if (!respuesta) return null;
  if (cuentaEnMemoria === undefined) cuentaEnMemoria = await leerCuenta();
  return respuesta.headers.get(CUENTA) === (cuentaEnMemoria ?? 'anonimo') ? respuesta : null;
}

// ─── Caché con límite (borra las entradas más antiguas) ─────────────
const guardable = (r) => r && r.status === 200 && r.type === 'basic' && !r.redirected && r.headers.has(CUENTA);

async function guardar(nombre, peticion, respuesta, limite) {
  const cache = await caches.open(nombre);
  await cache.delete(peticion); // vuelve a entrar al final: la más reciente
  await cache.put(peticion, respuesta);
  const claves = await cache.keys();
  for (const vieja of claves.slice(0, Math.max(0, claves.length - limite))) await cache.delete(vieja);
}

async function respuestaSinRed() {
  return (
    (await caches.match(SIN_RED, { cacheName: ESTATICOS })) ??
    new Response('Sin conexión', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } })
  );
}

// ─── Estrategias ────────────────────────────────────────────────────
async function cacheFirst(evento) {
  const guardada = await caches.match(evento.request, { ignoreSearch: false });
  if (guardada) return guardada;
  const respuesta = await fetch(evento.request);
  if (respuesta.ok && respuesta.type === 'basic') {
    const copia = respuesta.clone();
    evento.waitUntil(caches.open(ESTATICOS).then((c) => c.put(evento.request, copia)));
  }
  return respuesta;
}

async function pagina(evento, ruta) {
  const peticion = evento.request;
  if (PAGINAS_SOLO_RED.some((p) => empiezaCon(ruta, p))) {
    try {
      const respuesta = await fetch(peticion);
      evento.waitUntil(anotarCuenta(respuesta));
      return respuesta;
    } catch {
      return respuestaSinRed();
    }
  }
  try {
    const respuesta = await fetch(peticion);
    await anotarCuenta(respuesta);
    if (guardable(respuesta)) evento.waitUntil(guardar(PAGINAS, peticion, respuesta.clone(), LIMITE_PAGINAS));
    return respuesta;
  } catch {
    const guardada = await deEstaCuenta(await caches.match(peticion, { cacheName: PAGINAS }));
    return guardada ?? respuestaSinRed();
  }
}

async function datosRedPrimero(evento) {
  try {
    const respuesta = await fetch(evento.request);
    await anotarCuenta(respuesta);
    if (respuesta.status === 401) evento.waitUntil(olvidarCuenta());
    else if (guardable(respuesta)) evento.waitUntil(guardar(DATOS, evento.request, respuesta.clone(), LIMITE_DATOS));
    return respuesta;
  } catch (e) {
    const guardada = await deEstaCuenta(await caches.match(evento.request, { cacheName: DATOS }));
    if (guardada) return guardada;
    throw e; // la pantalla muestra su estado de error / sin conexión
  }
}

async function datosSWR(evento) {
  const guardada = await deEstaCuenta(await caches.match(evento.request, { cacheName: DATOS }));
  const deRed = fetch(evento.request).then(async (respuesta) => {
    await anotarCuenta(respuesta);
    if (guardable(respuesta)) await guardar(DATOS, evento.request, respuesta.clone(), LIMITE_DATOS);
    return respuesta;
  });
  if (guardada) {
    evento.waitUntil(deRed.catch(() => undefined));
    return guardada;
  }
  return deRed;
}

/** Miniaturas: cache-first. Sin red y sin guardar, la <img> falla y la tarjeta muestra el color de la categoría. */
async function miniatura(evento) {
  const guardada = await caches.match(evento.request, { cacheName: MINIATURAS });
  if (guardada) return guardada;
  const respuesta = await fetch(evento.request);
  if (respuesta.status === 200 && respuesta.type === 'cors') {
    evento.waitUntil(guardar(MINIATURAS, evento.request, respuesta.clone(), LIMITE_MINIATURAS).catch(() => undefined));
  }
  return respuesta;
}

// ─── Cola de avance ─────────────────────────────────────────────────
let envioEnCurso = null;

/** Envía la cola. Cada clase se borra solo cuando el servidor la guardó (200) o la rechazó para siempre (404). */
function enviarCola() {
  envioEnCurso ??= (async () => {
    let enviados = 0;
    let fallo = false;
    try {
      if (cuentaEnMemoria === undefined) cuentaEnMemoria = await leerCuenta();
      for (const item of await listarCola()) {
        // De otra cuenta (no debería pasar: se borra al cambiar de cuenta): nunca se envía con esta sesión.
        if (item.cuenta !== cuentaEnMemoria) {
          await quitarDeCola(item.clase);
          continue;
        }
        let respuesta;
        try {
          // El mismo POST que hace la pantalla: el servidor revisa sesión, rol, clase e inscripción.
          respuesta = await fetch('/api/progreso', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ clase: item.clase, video: item.video }),
          });
        } catch {
          fallo = true; // sin red otra vez: se queda en la cola
          break;
        }
        const cuenta = respuesta.headers.get(CUENTA);
        if (respuesta.status === 200 && (!cuenta || cuenta === item.cuenta)) {
          await quitarDeCola(item.clase);
          enviados++;
        } else if ([400, 403, 404, 409].includes(respuesta.status)) {
          // La clase ya no existe, ya no está inscrito, está bloqueada o falta ver el video: reintentar no cambia
          // nada. Se quita y la página, al abrir la clase, muestra el estado real.
          await quitarDeCola(item.clase);
        } else {
          fallo = true; // 401 (sesión vencida) o error del servidor: se reintenta después
          break;
        }
      }
      const restantes = (await listarCola()).length;
      await avisarClientes({ tipo: 'sincronizado', enviados, restantes });
      if (fallo) throw new Error('cola-pendiente');
    } finally {
      envioEnCurso = null;
    }
  })();
  return envioEnCurso;
}

async function avisarClientes(mensaje) {
  for (const cliente of await self.clients.matchAll({ type: 'window' })) cliente.postMessage(mensaje);
}

// ─── Ciclo de vida ──────────────────────────────────────────────────
self.addEventListener('install', (evento) => {
  evento.waitUntil(
    (async () => {
      const cache = await caches.open(ESTATICOS);
      await cache.addAll(PRECACHE.filter((u) => u !== SIN_RED));
      // /sin-red se guarda sin el rastro de redirección (una navegación no puede responder con una redirigida).
      const r = await fetch(SIN_RED, { cache: 'reload' });
      if (!r.ok) throw new Error('No se pudo guardar /sin-red');
      await cache.put(SIN_RED, new Response(await r.blob(), { status: 200, headers: r.headers }));
    })(),
  );
  // No se activa solo: la página muestra "Hay una nueva versión" y la persona decide (salvo la primera vez).
});

self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    (async () => {
      const vigentes = [ESTATICOS, PAGINAS, DATOS, MINIATURAS];
      for (const nombre of await caches.keys()) if (nombre.startsWith('av-') && !vigentes.includes(nombre)) await caches.delete(nombre);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (evento) => {
  const datos = evento.data ?? {};
  const responder = (r) => evento.ports[0]?.postMessage(r);
  if (datos.tipo === 'activar') {
    self.skipWaiting();
  } else if (datos.tipo === 'encolar') {
    const clase = Number(datos.clase);
    evento.waitUntil(
      (async () => {
        if (cuentaEnMemoria === undefined) cuentaEnMemoria = await leerCuenta();
        if (!Number.isInteger(clase) || clase <= 0 || !cuentaEnMemoria || cuentaEnMemoria === 'anonimo') return responder({ ok: false });
        // video = lo visto (tramos del reproductor) que no se pudo enviar sin red: el servidor lo une antes de
        // revisar el 70 %.
        const video = datos.video && typeof datos.video === 'object' ? datos.video : undefined;
        await operacion('cola-avance', 'readwrite', (s) => s.put({ clase, video, cuenta: cuentaEnMemoria, fecha: Date.now() }));
        try {
          await self.registration.sync?.register('avance');
        } catch {
          /* sin Background Sync: la página avisa al volver la red */
        }
        responder({ ok: true });
      })().catch(() => responder({ ok: false })),
    );
  } else if (datos.tipo === 'pendientes') {
    evento.waitUntil(
      listarCola()
        .then((cola) => responder({ clases: cola.filter((i) => i.cuenta === cuentaEnMemoria).map((i) => i.clase) }))
        .catch(() => responder({ clases: [] })),
    );
  } else if (datos.tipo === 'sincronizar') {
    evento.waitUntil(enviarCola().catch(() => undefined));
  } else if (datos.tipo === 'olvidar') {
    evento.waitUntil(olvidarCuenta().then(() => responder({ ok: true }), () => responder({ ok: false })));
  }
});

self.addEventListener('sync', (evento) => {
  if (evento.tag === 'avance') evento.waitUntil(enviarCola());
});

self.addEventListener('fetch', (evento) => {
  const peticion = evento.request;
  const url = new URL(peticion.url);
  if (peticion.method === 'GET' && esMiniatura(url)) {
    evento.respondWith(miniatura(evento).catch(() => Response.error()));
    return;
  }
  if (url.origin !== self.location.origin) return; // el video de YouTube y lo demás externo: siempre a la red

  if (peticion.method !== 'GET') {
    if (url.pathname === '/api/login' || url.pathname === '/api/logout') {
      evento.waitUntil(olvidarCuenta());
      // Cerrar sesión sin red: la vista sin red en lugar del error del navegador.
      if (peticion.mode === 'navigate') evento.respondWith(fetch(peticion).catch(respuestaSinRed));
    }
    return;
  }

  if (peticion.mode === 'navigate') {
    evento.respondWith(pagina(evento, url.pathname));
  } else if (esEstatico(url.pathname)) {
    evento.respondWith(cacheFirst(evento));
  } else if (DATOS_SWR.includes(url.pathname)) {
    evento.respondWith(datosSWR(evento));
  } else if (DATOS_RED_PRIMERO.includes(url.pathname)) {
    evento.respondWith(datosRedPrimero(evento));
  }
  // El resto (otras APIs, /api/admin/*, evaluación, verificar…) va a la red sin pasar por la caché.
});
