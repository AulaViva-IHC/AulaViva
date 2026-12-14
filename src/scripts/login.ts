// Login en el navegador: correo recordado (solo si la persona marca «Recordar mi correo»; nunca el de un admin;
// al cerrar sesión se ofrece olvidarlo), validación al salir del campo,
// mostrar contraseña, Bloq Mayús, envío con bucle perceptual y bloqueo con
// cuenta regresiva. "AulaViva hoy" (cifras del panel) es una isla de Preact (client:visible) en src/components/islas/CifrasAcceso.tsx.
import { ponerEstado, estaOcupado } from './boton';
import { procesar, retroalimentar } from './multimodal';
import { mostrarError, limpiarError, tieneError } from './campo';
import { accionSinRed, avisarSinRed, envioExitoso, quitarPendiente, registrarPendiente } from './conexion';
import { validarCorreo as validarCorreoEn, validarPassword as validarPasswordEn, iniciales } from '../lib/validacion';
import { idiomaUI, tx } from './textos';
import {
  $,
  anunciar as anunciarEn,
  CARGA_MINIMA_MS,
  CLAVE_CORREO_PASADO,
  CLAVE_CORREO_RECORDADO,
  CLAVE_ULTIMO_CORREO_ANTIGUA,
  ESPERA_EXITO_MS,
  enfocar,
  esperar,
  guardarLocal as guardar,
  leerLocal as leer,
  simulacion,
} from './util';

const CLAVE_CORREO = CLAVE_CORREO_RECORDADO;
// Mensajes de validación en el idioma de la pantalla
const validarCorreo = (v: string) => validarCorreoEn(v, idiomaUI());
const validarPassword = (v: string) => validarPasswordEn(v, idiomaUI());
const CLAVE_BLOQUEO = 'aulaviva:bloqueoHasta';

const form = $<HTMLFormElement>('[data-form-login]');
const correo = $<HTMLInputElement>('#correo');
const password = $<HTMLInputElement>('#password');
const enviar = $<HTMLButtonElement>('[data-enviar]');
const anuncio = $<HTMLElement>('[data-anuncio]');
const titulo = $<HTMLElement>('[data-titulo]');
const avatar = $<HTMLElement>('[data-avatar]');
const sugerido = $<HTMLElement>('[data-sugerido]');
const otroCorreo = $<HTMLButtonElement>('[data-otro-correo]');
const ayudaCorreo = $<HTMLElement>('#correo-ayuda');
const verPassword = $<HTMLButtonElement>('[data-ver-password]');
const mayus = $<HTMLElement>('[data-mayus]');
const avisoRed = $<HTMLElement>('[data-aviso-red]');
const reintentar = $<HTMLButtonElement>('[data-reintentar]');
const avisoBloqueo = $<HTMLElement>('[data-aviso-bloqueo]');
const cuenta = $<HTMLElement>('[data-cuenta]');
const recordar = $<HTMLInputElement>('[data-recordar]');
const avisoOlvidar = $<HTMLElement>('[data-aviso-olvidar]');
const olvidar = $<HTMLButtonElement>('[data-olvidar]');

const simular = simulacion();
const volver = form.dataset.volver ?? '';
const anunciar = (texto: string) => anunciarEn(anuncio, texto);

// ─── Correo recordado (valor por defecto inteligente) ─────────────────
const describeConAyuda = correo.getAttribute('aria-describedby') ?? '';

function modoRecordado(valor: string): void {
  correo.value = valor;
  correo.readOnly = true;
  avatar.textContent = iniciales(valor);
  avatar.hidden = false;
  sugerido.hidden = false;
  otroCorreo.hidden = false;
  ayudaCorreo.hidden = false;
  correo.setAttribute('aria-describedby', describeConAyuda);
}

function modoNuevo(): void {
  correo.readOnly = false;
  avatar.hidden = true;
  sugerido.hidden = true;
  otroCorreo.hidden = true;
  ayudaCorreo.hidden = true;
  correo.setAttribute('aria-describedby', describeConAyuda.replace('correo-ayuda', '').trim());
}

otroCorreo.addEventListener('click', () => {
  // Firma de Cancelación (Act. 14): se descarta el correo sugerido.
  retroalimentar(otroCorreo, 'cancelacion', tx('login.descartado'));
  modoNuevo();
  correo.value = '';
  recordar.checked = false; // otra cuenta: se recuerda solo si lo vuelve a marcar
  limpiarError(correo);
  correo.focus();
});

// Después de cerrar sesión (?sesion=cerrada): "Olvidar mi correo" lo borra de este dispositivo.
olvidar.addEventListener('click', () => {
  if (estaOcupado(olvidar)) return;
  guardar(CLAVE_CORREO, null);
  modoNuevo();
  correo.value = '';
  recordar.checked = false;
  limpiarError(correo);
  retroalimentar(olvidar, 'exito');
  window.setTimeout(() => {
    avisoOlvidar.hidden = true;
    titulo.textContent = titulo.dataset.bienvenida ?? '';
    enfocar(correo);
  }, ESPERA_EXITO_MS);
});

// ─── Validación al salir del campo ─────────────────────────────────
let correoTocado = false;

correo.addEventListener('input', () => {
  correoTocado = true;
  // Si ya mostraba un error, se corrige en vivo apenas el dato es válido.
  if (tieneError(correo) && !validarCorreo(correo.value)) limpiarError(correo);
});
correo.addEventListener('blur', () => {
  if (correo.readOnly || (!correoTocado && !correo.value)) return;
  const error = validarCorreo(correo.value);
  if (error) mostrarError(correo, error);
  else limpiarError(correo);
});
password.addEventListener('input', () => {
  if (tieneError(password)) limpiarError(password);
});

// ─── Mostrar u ocultar contraseña ───────────────────────────────────
verPassword.addEventListener('click', () => {
  const mostrar = password.type === 'password';
  password.type = mostrar ? 'text' : 'password';
  verPassword.setAttribute('aria-pressed', String(mostrar));
  verPassword.setAttribute('aria-label', mostrar ? tx('acceso.ocultarPassword') : tx('acceso.mostrarPassword'));
});

// ─── Aviso de Bloq Mayús ────────────────────────────────────────────
function revisarMayus(evento: KeyboardEvent | MouseEvent): void {
  if (typeof evento.getModifierState !== 'function') return;
  const activo = evento.getModifierState('CapsLock');
  const texto = activo ? tx('acceso.mayus') : '';
  if (mayus.textContent !== texto) mayus.textContent = texto;
}
password.addEventListener('keydown', revisarMayus);
password.addEventListener('keyup', revisarMayus);
password.addEventListener('mousedown', revisarMayus);
password.addEventListener('blur', () => (mayus.textContent = ''));

// ─── Estados del formulario ────────────────────────────────────────
function bloquearCampos(bloqueado: boolean): void {
  for (const el of [correo, password, verPassword, otroCorreo, recordar]) el.disabled = bloqueado;
}

// Act. 24: sin red ya no se usa este aviso; la acción queda pendiente en el aviso global (conexion.ts).
// Este aviso queda para cuando el servidor no responde.
function mostrarAvisoRed(): void {
  $<HTMLElement>('[data-aviso-red-titulo]').textContent = tx('acceso.redTitulo');
  $<HTMLElement>('[data-aviso-red-detalle]').textContent = tx('acceso.redDetalle');
  avisoRed.hidden = false;
  avisoRed.classList.remove('anima-aparecer');
  void avisoRed.offsetWidth;
  avisoRed.classList.add('anima-aparecer');
  anunciar(tx('acceso.redAnuncio'));
}

/** Pendiente del aviso global: vuelve a iniciar sesión solo cuando la persona lo pide. */
const PENDIENTE_LOGIN = {
  id: 'login',
  texto: tx('login.enviar'),
  reintentar: () => {
    if (!validarCorreo(correo.value) && !validarPassword(password.value)) void iniciarSesion();
    else enfocar(validarCorreo(correo.value) ? correo : password);
  },
};

function errorCredenciales(restantes?: number): void {
  const mensaje = document.createDocumentFragment();
  mensaje.append(`${tx('login.credenciales')} `);
  const enlace = document.createElement('a');
  enlace.href = '/recuperar';
  enlace.textContent = tx('acceso.recuperaPassword');
  mensaje.append(enlace, '.');
  if (restantes !== undefined && restantes > 0 && restantes <= 2) {
    mensaje.append(` ${restantes === 1 ? tx('login.intentoUno') : tx('login.intentos', { n: restantes })}`);
  }
  mostrarError(password, mensaje, { sacudir: true });
  // En /estados el error se muestra sin sonido (nunca suena sin una acción del usuario).
  if (simular) ponerEstado(enviar, 'error');
  else retroalimentar(enviar, 'error', tx('login.errorCredenciales'));
}

// ─── Bloqueo con cuenta regresiva ───────────────────────────────────
let temporizador = 0;

function formatoCuenta(segundos: number): string {
  const m = Math.floor(segundos / 60);
  const s = segundos % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function iniciarBloqueo(segundos: number): void {
  const hasta = Date.now() + segundos * 1000;
  guardar(CLAVE_BLOQUEO, String(hasta));
  avisoBloqueo.hidden = false;
  enviar.disabled = true;
  window.clearInterval(temporizador);

  const pintar = () => {
    const restan = Math.max(0, Math.ceil((hasta - Date.now()) / 1000));
    cuenta.textContent = formatoCuenta(restan);
    if (restan === 0) {
      window.clearInterval(temporizador);
      avisoBloqueo.hidden = true;
      enviar.disabled = false;
      guardar(CLAVE_BLOQUEO, null);
      anunciar(tx('acceso.yaPuedes'));
    }
  };
  pintar();
  temporizador = window.setInterval(pintar, 250);
  anunciar(tx('login.bloqueoAnuncio', { cuenta: formatoCuenta(segundos) }));
}

// ─── Envío ─────────────────────────────────────────────────────────
async function iniciarSesion(): Promise<void> {
  if (estaOcupado(enviar)) return; // ningún botón se envía dos veces

  const errorCorreo = validarCorreo(correo.value);
  const errorPassword = validarPassword(password.value);
  if (errorCorreo) mostrarError(correo, errorCorreo);
  if (errorPassword) mostrarError(password, errorPassword);
  if (errorCorreo || errorPassword) {
    retroalimentar(enviar, 'error', errorCorreo ? tx('login.revisaCorreo', { error: errorCorreo }) : tx('login.revisaPassword', { error: errorPassword ?? '' }));
    (errorCorreo ? correo : password).focus();
    return;
  }

  avisoRed.hidden = true;
  limpiarError(correo);
  limpiarError(password);
  procesar(enviar);
  bloquearCampos(true);
  anunciar(tx('login.ingresando'));
  const inicio = performance.now();
  const terminarCarga = () => esperar(Math.max(0, CARGA_MINIMA_MS - (performance.now() - inicio)));

  let respuesta: Response;
  try {
    if (!navigator.onLine) throw new Error('sin conexión');
    respuesta = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ correo: correo.value, password: password.value, volver }),
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    await terminarCarga();
    bloquearCampos(false);
    if (navigator.onLine) {
      retroalimentar(enviar, 'error', ''); // el aviso de red ya se anuncia (assertive)
      mostrarAvisoRed();
    } else {
      accionSinRed(enviar, PENDIENTE_LOGIN);
    }
    return;
  }
  quitarPendiente('login');

  const datos = await respuesta.json().catch(() => ({}));
  await terminarCarga();

  if (respuesta.ok) {
    // Visual + earcon + vibración + "Sesión iniciada" en el mismo instante.
    retroalimentar(enviar, 'exito');
    envioExitoso(form);
    // Solo con la casilla marcada y nunca para un administrador; si no, se olvida el que hubiera.
    guardar(CLAVE_CORREO, recordar.checked && datos.rol !== 'admin' ? correo.value.trim().toLowerCase() : null);
    guardar(CLAVE_BLOQUEO, null);
    window.setTimeout(() => window.location.assign(datos.destino ?? '/inicio'), ESPERA_EXITO_MS);
    return;
  }

  bloquearCampos(false);
  if (respuesta.status === 401) {
    password.value = '';
    errorCredenciales(datos.restantes);
    password.focus();
  } else if (respuesta.status === 429) {
    retroalimentar(enviar, 'error', ''); // iniciarBloqueo anuncia la cuenta regresiva
    iniciarBloqueo(Number(datos.segundos) || 300);
  } else if (respuesta.status === 403 && datos.error === 'desactivado') {
    // db/08: cuenta desactivada por un administrador (solo se dice si la contraseña era correcta).
    mostrarError(password, datos.mensaje, { sacudir: true });
    retroalimentar(enviar, 'error', datos.mensaje);
    password.focus();
  } else if (respuesta.status === 422 && datos.campo) {
    const campo = datos.campo === 'correo' ? correo : password;
    mostrarError(campo, datos.mensaje, { sacudir: true });
    retroalimentar(enviar, 'error', datos.mensaje);
    campo.focus();
  } else {
    retroalimentar(enviar, 'error', '');
    mostrarAvisoRed();
  }
}

form.addEventListener('submit', (evento) => {
  evento.preventDefault();
  void iniciarSesion();
});

reintentar.addEventListener('click', async () => {
  if (estaOcupado(reintentar)) return;
  ponerEstado(reintentar, 'cargando');
  await esperar(CARGA_MINIMA_MS);
  ponerEstado(reintentar, 'normal');
  avisoRed.hidden = true;
  if (!validarCorreo(correo.value) && !validarPassword(password.value)) {
    void iniciarSesion();
  } else {
    enfocar(validarCorreo(correo.value) ? correo : password);
  }
});

// ─── Arranque ──────────────────────────────────────────────────────
// Antes se recordaba el último correo sin preguntar: ese dato se borra (no se sugiere nada que no se pidió).
guardar(CLAVE_ULTIMO_CORREO_ANTIGUA, null);
const recordado = simular ? (simular === 'vacio' ? null : 'gbarreto@correo.com') : leer(CLAVE_CORREO);
// Correo que viene de Crear cuenta en esta pestaña ("ya tiene una cuenta" → Inicia sesión): solo rellena el campo.
let pasado: string | null = null;
try {
  pasado = sessionStorage.getItem(CLAVE_CORREO_PASADO);
  sessionStorage.removeItem(CLAVE_CORREO_PASADO);
} catch {
  /* sin almacenamiento */
}

if (recordado && !validarCorreo(recordado)) {
  modoRecordado(recordado);
  recordar.checked = true; // ya lo había pedido; si la desmarca, se olvida al entrar
  if (new URLSearchParams(location.search).get('sesion') === 'cerrada' && !simular) {
    avisoOlvidar.hidden = false;
    enfocar(olvidar);
  } else enfocar(password); // si ya sabemos el correo, el foco va a la contraseña
} else {
  modoNuevo();
  // Estado vacío (primera vez en este dispositivo)
  titulo.textContent = titulo.dataset.bienvenida ?? '';
  if (pasado && !validarCorreo(pasado) && !correo.value) {
    correo.value = pasado;
    enfocar(password);
  } else enfocar(correo);
}
// Sin "?sesion=cerrada" en la URL: al recargar no vuelve a salir el aviso.
if (location.search.includes('sesion=')) {
  const u = new URL(location.href);
  u.searchParams.delete('sesion');
  history.replaceState(null, '', u);
}

const bloqueoGuardado = Number(leer(CLAVE_BLOQUEO));
if (bloqueoGuardado > Date.now()) iniciarBloqueo(Math.ceil((bloqueoGuardado - Date.now()) / 1000));

// Estados forzados para /estados (solo desarrollo)
if (simular === 'cargando') {
  password.value = 'contraseña';
  procesar(enviar);
  bloquearCampos(true);
} else if (simular === 'error-red') {
  password.value = 'contraseña';
  registrarPendiente(PENDIENTE_LOGIN);
  avisarSinRed();
} else if (simular === 'error-credenciales') {
  errorCredenciales();
} else if (simular === 'bloqueo') {
  iniciarBloqueo(299);
}
