// Crear cuenta en el navegador: validación al salir de cada campo, requisitos de la
// contraseña en una sola lista que se marca en vivo (el error del campo solo remite a ella, sin repetirla),
// Bloq Mayús, mostrar/ocultar, botón que explica qué falta y envío con el bucle perceptual completo.
// Al cambiar de idioma la página se recarga: nombre y correo se conservan (conexion.ts, data-conservar).
import { ponerEstado, estaOcupado } from './boton';
import { procesar, retroalimentar } from './multimodal';
import { mostrarError, limpiarError, sacudir, tieneError } from './campo';
import { accionSinRed, avisarSinRed, envioExitoso, quitarPendiente, registrarPendiente } from './conexion';
import {
  REQUISITOS_PASSWORD,
  enumerar,
  validarConfirmacion,
  validarCorreo,
  validarNombre,
  validarPasswordNueva,
} from '../lib/validacion';
import { idiomaUI, tx } from './textos';
import {
  $,
  $$,
  anunciar as anunciarEn,
  CARGA_MINIMA_MS,
  CLAVE_CORREO_PASADO,
  completarCarga,
  ESPERA_EXITO_MS,
  enfocar,
  esperar,
  pedirJSON,
  simulacion,
} from './util';

const form = $<HTMLFormElement>('[data-form-registro]');
const nombre = $<HTMLInputElement>('#nombre');
const correo = $<HTMLInputElement>('#correo');
const password = $<HTMLInputElement>('#password');
const confirmacion = $<HTMLInputElement>('#confirmacion');
const terminos = $<HTMLInputElement>('#terminos');
const grupoTerminos = terminos.closest<HTMLElement>('[data-campo]')!;
const enviar = $<HTMLButtonElement>('[data-enviar]');
const faltan = $<HTMLElement>('[data-faltan]');
const listaRequisitos = $<HTMLElement>('#requisitos');
const anuncio = $<HTMLElement>('[data-anuncio]');
const avisoRed = $<HTMLElement>('[data-aviso-red]');
const reintentar = $<HTMLButtonElement>('[data-reintentar]');
const avisoLimite = $<HTMLElement>('[data-aviso-limite]');
const cuenta = $<HTMLElement>('[data-cuenta]');

const simular = simulacion();
const volver = form.dataset.volver ?? '';
const anunciar = (texto: string) => anunciarEn(anuncio, texto);

// ─── Reglas de cada campo ──────────────────────────────────────────
type Campo = HTMLInputElement;
const reglas = new Map<Campo, { validar: () => string | null; falta: string }>([
  [nombre, { validar: () => validarNombre(nombre.value, idiomaUI()), falta: tx('registro.faltaNombre') }],
  [correo, { validar: () => validarCorreo(correo.value, idiomaUI()), falta: tx('registro.faltaCorreo') }],
  [password, { validar: () => validarPasswordNueva(password.value, idiomaUI()), falta: tx('registro.faltaPassword') }],
  [confirmacion, { validar: () => validarConfirmacion(password.value, confirmacion.value, idiomaUI()), falta: tx('registro.faltaConfirmar') }],
]);
const campos = [...reglas.keys()];
const tocados = new Set<Campo>();

// Errores que llegan del servidor (p. ej. "ese correo ya tiene cuenta") hasta que se cambie el valor.
const erroresServidor = new Map<Campo, { valor: string; mensaje: string | Node }>();

function errorDe(campo: Campo): string | null {
  return reglas.get(campo)!.validar();
}

function revisar(campo: Campo): void {
  const error = errorDe(campo);
  if (campo === password) {
    // Requisitos sin cumplir: se marcan en la lista (✕ + "falta") y el campo solo remite a ella.
    const faltanRequisitos = !!password.value && REQUISITOS_PASSWORD.some((r) => !r.cumple(password.value));
    listaRequisitos.toggleAttribute('data-revisar', faltanRequisitos);
    pintarRequisitos();
    if (faltanRequisitos) return mostrarError(campo, tx('validacion.passwordLista'));
  }
  if (error) mostrarError(campo, error);
  else limpiarError(campo);
}

function mostrarErrorTerminos(): void {
  grupoTerminos.classList.add('is-error');
  terminos.setAttribute('aria-invalid', 'true');
  grupoTerminos.querySelector('[data-mensaje]')!.textContent = tx('validacion.terminos');
}
function limpiarErrorTerminos(): void {
  grupoTerminos.classList.remove('is-error');
  terminos.removeAttribute('aria-invalid');
  grupoTerminos.querySelector('[data-mensaje]')!.textContent = '';
}

// ─── El botón dice qué falta ───────────────────────────────────────
function pendientes(): string[] {
  const lista = campos
    .filter((c) => errorDe(c) || erroresServidor.get(c)?.valor === c.value)
    .map((c) => (!errorDe(c) && c === correo ? tx('registro.faltaOtroCorreo') : reglas.get(c)!.falta));
  if (!terminos.checked) lista.push(tx('registro.faltaTerminos'));
  return lista;
}

let bloqueadoHasta = 0;

function actualizarBoton(): void {
  if (enviar.dataset.estado === 'cargando' || enviar.dataset.estado === 'exito') return;
  const lista = pendientes();
  const listo = lista.length === 0 && bloqueadoHasta <= Date.now();
  enviar.setAttribute('aria-disabled', String(!listo));
  if (lista.length) {
    faltan.textContent = tx('registro.falta', { lista: enumerar(lista, idiomaUI()) });
    delete faltan.dataset.listo;
  } else if (bloqueadoHasta > Date.now()) {
    faltan.textContent = tx('registro.esperaPausa');
    delete faltan.dataset.listo;
  } else {
    faltan.textContent = tx('registro.listo');
    faltan.dataset.listo = '';
  }
}

// ─── Validación: al salir del campo; se corrige en vivo ─────────────
for (const campo of campos) {
  campo.addEventListener('blur', () => {
    if (campo.disabled) return;
    if (!tocados.has(campo) && !campo.value) return;
    tocados.add(campo);
    const delServidor = erroresServidor.get(campo);
    if (delServidor && delServidor.valor === campo.value) return; // sigue el aviso del servidor
    revisar(campo);
  });
  campo.addEventListener('input', () => {
    tocados.add(campo);
    erroresServidor.delete(campo);
    // Con error a la vista, se limpia apenas el dato es válido (no se grita mientras escribe).
    if (tieneError(campo) && !errorDe(campo)) limpiarError(campo);
    actualizarBoton();
  });
}

// La confirmación se vuelve a revisar cuando cambia la contraseña.
password.addEventListener('input', () => {
  pintarRequisitos();
  if (tocados.has(confirmacion) && confirmacion.value) {
    if (errorDe(confirmacion)) {
      if (tieneError(confirmacion)) mostrarError(confirmacion, errorDe(confirmacion)!);
    } else limpiarError(confirmacion);
  }
});
// En la confirmación, el acierto se muestra en vivo apenas coincide.
confirmacion.addEventListener('input', () => {
  if (confirmacion.value && confirmacion.value.length >= password.value.length && errorDe(confirmacion)) {
    mostrarError(confirmacion, errorDe(confirmacion)!);
  }
});

terminos.addEventListener('change', () => {
  if (terminos.checked) limpiarErrorTerminos();
  actualizarBoton();
});

// ─── Requisitos: una sola lista que se va marcando ─────────────────
function pintarRequisitos(): void {
  const revisando = listaRequisitos.hasAttribute('data-revisar');
  for (const r of REQUISITOS_PASSWORD) {
    const li = $<HTMLElement>(`[data-requisito="${r.id}"]`);
    const cumple = r.cumple(password.value);
    li.dataset.cumple = String(cumple);
    li.querySelector('[data-requisito-estado]')!.textContent = cumple ? tx('registro.cumplido') : revisando ? tx('registro.falta2') : tx('registro.pendiente');
  }
  // Ya cumple todo: la lista deja de marcar faltas.
  if (revisando && REQUISITOS_PASSWORD.every((r) => r.cumple(password.value))) listaRequisitos.removeAttribute('data-revisar');
}

// ─── Mostrar u ocultar contraseña ──────────────────────────────────
for (const boton of $$<HTMLButtonElement>('[data-ver]')) {
  const campo = $<HTMLInputElement>(`#${boton.dataset.ver}`);
  boton.addEventListener('click', () => {
    const mostrar = campo.type === 'password';
    campo.type = mostrar ? 'text' : 'password';
    boton.setAttribute('aria-pressed', String(mostrar));
    boton.setAttribute('aria-label', mostrar ? tx('acceso.ocultarPassword') : tx('acceso.mostrarPassword'));
  });
}

// ─── Bloq Mayús ────────────────────────────────────────────────────
for (const aviso of $$<HTMLElement>('[data-mayus]')) {
  const campo = $<HTMLInputElement>(`#${aviso.dataset.mayus}`);
  const revisarMayus = (e: KeyboardEvent | MouseEvent) => {
    if (typeof e.getModifierState !== 'function') return;
    const texto = e.getModifierState('CapsLock') ? tx('acceso.mayus') : '';
    if (aviso.textContent !== texto) aviso.textContent = texto;
  };
  campo.addEventListener('keydown', revisarMayus);
  campo.addEventListener('keyup', revisarMayus);
  campo.addEventListener('mousedown', revisarMayus);
  campo.addEventListener('blur', () => (aviso.textContent = ''));
}

// ─── Estados del formulario ────────────────────────────────────────
function bloquearCampos(bloqueado: boolean): void {
  for (const el of [...campos, terminos, ...$$<HTMLButtonElement>('[data-ver]')]) el.disabled = bloqueado;
}

// Act. 24: sin red, la cuenta queda pendiente en el aviso global (conexion.ts); este aviso es para el servidor.
function mostrarAvisoRed(): void {
  $<HTMLElement>('[data-aviso-red-titulo]').textContent = tx('acceso.redTitulo');
  $<HTMLElement>('[data-aviso-red-detalle]').textContent = tx('registro.redDetalle');
  avisoRed.hidden = false;
  avisoRed.classList.remove('anima-aparecer');
  void avisoRed.offsetWidth;
  avisoRed.classList.add('anima-aparecer');
  anunciar(tx('registro.redAnuncio'));
}

/** Crear la cuenta no se reenvía solo: espera a que la persona lo pida. */
const PENDIENTE_REGISTRO = { id: 'registro', texto: tx('registro.pendiente2'), reintentar: () => void crearCuenta() };

let temporizador = 0;
function iniciarLimite(segundos: number): void {
  bloqueadoHasta = Date.now() + segundos * 1000;
  avisoLimite.hidden = false;
  window.clearInterval(temporizador);
  const pintar = () => {
    const restan = Math.max(0, Math.ceil((bloqueadoHasta - Date.now()) / 1000));
    cuenta.textContent = `${Math.floor(restan / 60)}:${String(restan % 60).padStart(2, '0')}`;
    if (restan === 0) {
      window.clearInterval(temporizador);
      avisoLimite.hidden = true;
      anunciar(tx('acceso.yaPuedes'));
      actualizarBoton();
    }
  };
  pintar();
  temporizador = window.setInterval(pintar, 250);
  actualizarBoton();
}

function errorCorreoExiste(): void {
  const mensaje = document.createDocumentFragment();
  mensaje.append(`${tx('registro.existe')} `);
  const login = document.createElement('a');
  login.href = '/login';
  login.textContent = tx('acceso.iniciaSesion');
  // Al ir al login, ese correo ya va escrito (solo en esta pestaña; no se "recuerda" sin permiso).
  login.addEventListener('click', () => {
    try {
      sessionStorage.setItem(CLAVE_CORREO_PASADO, correo.value.trim().toLowerCase());
    } catch {
      /* sin almacenamiento */
    }
  });
  const recuperar = document.createElement('a');
  recuperar.href = '/recuperar';
  recuperar.textContent = tx('acceso.recuperaPassword');
  mensaje.append(login, ` ${tx('acceso.o')} `, recuperar, '.');
  erroresServidor.set(correo, { valor: correo.value, mensaje });
  mostrarError(correo, mensaje, { sacudir: true });
}

// ─── Envío ─────────────────────────────────────────────────────────
async function crearCuenta(): Promise<void> {
  if (estaOcupado(enviar)) return; // ningún botón se envía dos veces

  if (enviar.getAttribute('aria-disabled') === 'true') {
    // Se explica qué falta en cada campo y el botón se sacude.
    for (const c of campos) {
      tocados.add(c);
      if (!erroresServidor.has(c)) revisar(c);
    }
    if (!terminos.checked) mostrarErrorTerminos();
    sacudir(faltan);
    actualizarBoton(); // actualiza el texto de "falta…"
    // Error multimodal: sacudida + earcon grave + vibración + qué falta (assertive).
    retroalimentar(enviar, 'error', faltan.textContent ?? '');
    actualizarBoton(); // vuelve a poner aria-disabled (ponerEstado lo quita)
    const primero = campos.find((c) => tieneError(c)) ?? (!terminos.checked ? terminos : null);
    primero?.focus();
    return;
  }

  avisoRed.hidden = true;
  procesar(enviar);
  bloquearCampos(true);
  anunciar(tx('registro.creando'));
  const inicio = performance.now();

  let respuesta: Response;
  let datos: { destino?: string; campo?: string; mensaje?: string; segundos?: number };
  try {
    ({ respuesta, datos } = await pedirJSON<typeof datos>('/api/registro', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nombre: nombre.value,
        correo: correo.value,
        password: password.value,
        confirmacion: confirmacion.value,
        terminos: terminos.checked,
        volver,
      }),
    }));
  } catch (e) {
    await completarCarga(inicio);
    bloquearCampos(false);
    if ((e as Error).message === 'sin-conexion') {
      accionSinRed(enviar, PENDIENTE_REGISTRO);
      actualizarBoton();
    } else {
      retroalimentar(enviar, 'error', ''); // el aviso de red ya se anuncia
      actualizarBoton();
      mostrarAvisoRed();
    }
    return;
  }
  await completarCarga(inicio);
  quitarPendiente('registro');

  if (respuesta.ok) {
    // Visual + earcon + vibración + "Cuenta creada" en el mismo instante.
    retroalimentar(enviar, 'exito');
    envioExitoso(form);
    window.setTimeout(() => window.location.assign(datos.destino ?? '/inicio'), ESPERA_EXITO_MS);
    return;
  }

  bloquearCampos(false);
  retroalimentar(
    enviar,
    'error',
    respuesta.status === 409
      ? tx('registro.existeError')
      : respuesta.status === 422
        ? (datos.mensaje ?? tx('registro.revisaMarcados'))
        : '', // 429 y error del servidor se anuncian en su propio aviso
  );
  if (respuesta.status === 409) {
    errorCorreoExiste();
    correo.focus();
  } else if (respuesta.status === 429) {
    iniciarLimite(Number(datos.segundos) || 900);
    anunciar(tx('registro.limiteAnuncio'));
  } else if (respuesta.status === 422 && datos.campo) {
    if (datos.campo === 'terminos') {
      mostrarErrorTerminos();
      terminos.focus();
    } else {
      const campo = $<HTMLInputElement>(`#${datos.campo}`);
      mostrarError(campo, datos.mensaje ?? tx('registro.revisaDato'), { sacudir: true });
      campo.focus();
    }
  } else {
    mostrarAvisoRed();
  }
  actualizarBoton();
}

form.addEventListener('submit', (e) => {
  e.preventDefault();
  void crearCuenta();
});

reintentar.addEventListener('click', async () => {
  if (estaOcupado(reintentar)) return;
  ponerEstado(reintentar, 'cargando');
  await esperar(CARGA_MINIMA_MS);
  ponerEstado(reintentar, 'normal');
  avisoRed.hidden = true;
  void crearCuenta();
});

// ─── Arranque ──────────────────────────────────────────────────────
function rellenar(): void {
  nombre.value = 'Ana Torres Quispe';
  correo.value = 'ana.torres@correo.com';
  password.value = 'Aulaviva2026';
  confirmacion.value = 'Aulaviva2026';
  terminos.checked = true;
  campos.forEach((c) => tocados.add(c));
}

if (simular === 'ideal' || simular === 'error-red') {
  rellenar();
} else if (simular === 'cargando') {
  rellenar();
} else if (simular === 'parcial') {
  nombre.value = 'Ana Torres Quispe';
}

pintarRequisitos();
actualizarBoton();

if (simular === 'cargando') {
  procesar(enviar);
  bloquearCampos(true);
} else if (simular === 'error-red') {
  registrarPendiente(PENDIENTE_REGISTRO);
  avisarSinRed();
} else {
  enfocar(nombre);
}
