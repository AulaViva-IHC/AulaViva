// Asistente de ayuda (Asistente.astro). Chat de reglas con POST /api/asistente, dictado y lectura en voz alta.
//   - Abrir: botón "Ayuda" o Alt+P (evento "atajo:asistente" de atajos.ts; no durante una evaluación).
//   - <dialog> con showModal(): foco atrapado, Esc cierra (firma de Cancelación) y el foco vuelve al botón.
//   - Mensajes en role="log" (aria-live polite): el lector oye cada respuesta.
//   - Micrófono: Web Speech API (SpeechRecognition / webkitSpeechRecognition) en es-PE o en-US; en quechua no
//     hay reconocimiento: solo texto. Si el navegador no lo tiene, el botón no aparece. Chrome reconoce la voz
//     en sus servidores (necesita Internet): se avisa debajo del campo.
//   - Voz: speechSynthesis lee cada respuesta (es-PE / en-US; en quechua no), con botón para silenciar.
import { procesar, retroalimentar } from './multimodal';
import { estaOcupado, ponerEstado } from './boton';
import { abrirModal } from './modal';
import { guardarLocal, leerLocal, pedirJSON } from './util';
import { idiomaUI, tx } from './textos';

interface Respuesta {
  respuesta: string;
  enlaces: { texto: string; href: string; lang?: string }[];
  sugerencias: string[];
  accion?: string;
}

interface Reconocedor {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
}

const CLAVE_VOZ = 'aulaviva:asistenteVoz';
const LOCALES: Record<string, string> = { es: 'es-PE', en: 'en-US' };

let iniciado = false;
export function iniciarAsistente(): void {
  if (iniciado) return;
  iniciado = true;
  const dialogo = document.querySelector<HTMLDialogElement>('[data-asistente]');
  // Puede haber dos: el flotante y, en el admin, el de la barra superior (el flotante queda oculto por CSS).
  const botones = [...document.querySelectorAll<HTMLButtonElement>('[data-asistente-abrir]')];
  if (!dialogo || !botones.length) return;
  let abrir = botones.find((b) => b.offsetParent !== null) ?? botones[0];
  const mensajes = dialogo.querySelector<HTMLElement>('[data-asistente-mensajes]')!;
  const sugerencias = dialogo.querySelector<HTMLElement>('[data-asistente-sugerencias]')!;
  const form = dialogo.querySelector<HTMLFormElement>('[data-asistente-form]')!;
  const campo = dialogo.querySelector<HTMLInputElement>('[data-asistente-texto]')!;
  const enviar = form.querySelector<HTMLButtonElement>('button[type=submit]')!;
  const mic = dialogo.querySelector<HTMLButtonElement>('[data-asistente-mic]')!;
  const voz = dialogo.querySelector<HTMLButtonElement>('[data-asistente-voz]')!;
  const aviso = dialogo.querySelector<HTMLElement>('[data-asistente-aviso]')!;

  const idioma = idiomaUI();
  const locale = LOCALES[idioma];
  const w = window as unknown as { SpeechRecognition?: new () => Reconocedor; webkitSpeechRecognition?: new () => Reconocedor };
  const Reconocimiento = locale ? (w.SpeechRecognition ?? w.webkitSpeechRecognition) : undefined;
  const sintesis = locale && 'speechSynthesis' in window ? window.speechSynthesis : null;

  // Lectura en voz alta: solo donde el navegador la tiene y en es/en.
  let leer = leerLocal(CLAVE_VOZ) !== 'no';
  if (sintesis) {
    voz.hidden = false;
    pintarVoz();
    voz.addEventListener('click', () => {
      leer = !leer;
      guardarLocal(CLAVE_VOZ, leer ? null : 'no');
      if (!leer) sintesis.cancel();
      pintarVoz();
      retroalimentar(voz, 'exito', tx(leer ? 'asistente.vozActivada' : 'asistente.vozSilenciada'));
      window.setTimeout(() => ponerEstado(voz, 'normal'), 600);
    });
  }
  function pintarVoz(): void {
    voz.setAttribute('aria-pressed', String(leer));
    const etiqueta = tx(leer ? 'asistente.silenciar' : 'asistente.leerEnVoz');
    voz.setAttribute('aria-label', etiqueta);
    voz.title = etiqueta;
  }
  function decir(texto: string): void {
    if (!sintesis || !leer || !locale) return;
    sintesis.cancel();
    const u = new SpeechSynthesisUtterance(texto);
    u.lang = locale;
    sintesis.speak(u);
  }

  // Micrófono.
  let reconocedor: Reconocedor | null = null;
  let avisoBase = '';
  if (Reconocimiento) {
    mic.hidden = false;
    avisoBase = tx('asistente.avisoVoz');
    aviso.textContent = avisoBase;
    mic.addEventListener('click', () => (reconocedor ? reconocedor.stop() : escuchar()));
  } else if (idioma === 'qu') {
    avisoBase = tx('asistente.soloTextoQuechua');
    aviso.textContent = avisoBase;
  }
  function escuchar(): void {
    if (!Reconocimiento || !locale) return;
    sintesis?.cancel();
    const r = new Reconocimiento();
    r.lang = locale;
    r.interimResults = true;
    r.maxAlternatives = 1;
    r.continuous = false;
    let final = '';
    r.onresult = (e) => {
      let texto = '';
      for (let i = 0; i < e.results.length; i++) {
        texto += e.results[i][0].transcript;
        if (e.results[i].isFinal) final = texto;
      }
      campo.value = texto;
    };
    r.onerror = (e) => {
      const clave =
        e.error === 'not-allowed' || e.error === 'service-not-allowed'
          ? 'asistente.micSinPermiso'
          : e.error === 'network'
            ? 'asistente.micSinRed'
            : e.error === 'no-speech'
              ? 'asistente.micSinVoz'
              : e.error === 'audio-capture'
                ? 'asistente.micNoHay'
                : '';
      // El mensaje queda escrito bajo el campo (no solo se anuncia) y el foco vuelve al campo para escribir.
      const mensaje = tx(clave || 'asistente.micFallo');
      aviso.textContent = mensaje;
      retroalimentar(mic, 'error', mensaje);
      campo.focus();
    };
    r.onend = () => {
      reconocedor = null;
      mic.setAttribute('aria-pressed', 'false');
      mic.setAttribute('aria-label', tx('asistente.hablar'));
      mic.dataset.tooltip = tx('asistente.hablar');
      campo.focus();
      if (final.trim()) void preguntar(final.trim());
    };
    reconocedor = r;
    mic.setAttribute('aria-pressed', 'true');
    mic.setAttribute('aria-label', tx('asistente.dejarDeHablar'));
    mic.dataset.tooltip = tx('asistente.dejarDeHablar');
    aviso.textContent = avisoBase;
    try {
      r.start();
      retroalimentar(null, 'exito-suave', tx('asistente.escuchando'));
    } catch {
      reconocedor = null;
      mic.setAttribute('aria-pressed', 'false');
      mic.setAttribute('aria-label', tx('asistente.hablar'));
      mic.dataset.tooltip = tx('asistente.hablar');
      aviso.textContent = tx('asistente.micFallo');
      retroalimentar(mic, 'error', tx('asistente.micFallo'));
      campo.focus();
    }
  }

  function agregar(tipo: 'yo' | 'bot', texto: string, enlaces: Respuesta['enlaces'] = []): HTMLElement {
    const p = document.createElement('div');
    p.className = `msg msg--${tipo}`;
    const cuerpo = document.createElement('p');
    cuerpo.textContent = texto;
    p.append(cuerpo);
    if (enlaces.length) {
      const lista = document.createElement('ul');
      lista.className = 'msg__enlaces m-0 p-0 list-none';
      for (const e of enlaces) {
        const li = document.createElement('li');
        const a = document.createElement('a');
        a.href = e.href;
        a.textContent = `${e.texto} →`;
        if (e.lang) a.lang = e.lang;
        li.append(a);
        lista.append(li);
      }
      p.append(lista);
    }
    mensajes.append(p);
    mensajes.scrollTop = mensajes.scrollHeight;
    return p;
  }

  function pintarSugerencias(lista: string[]): void {
    sugerencias.replaceChildren(
      ...lista.slice(0, 4).map((s) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'chip-sug';
        b.textContent = s;
        return b;
      }),
    );
  }

  async function preguntar(texto: string): Promise<void> {
    if (!texto || estaOcupado(enviar)) return;
    agregar('yo', texto);
    campo.value = '';
    procesar(enviar);
    const pensando = agregar('bot', tx('asistente.pensando'));
    pensando.classList.add('msg--pensando');
    pensando.setAttribute('aria-hidden', 'true');
    try {
      const { respuesta, datos } = await pedirJSON<Respuesta>('/api/asistente', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ texto }),
      });
      pensando.remove();
      if (!respuesta.ok) throw new Error(String(respuesta.status));
      agregar('bot', datos.respuesta, datos.enlaces);
      pintarSugerencias(datos.sugerencias ?? []);
      ponerEstado(enviar, 'normal');
      decir(datos.respuesta);
      if (datos.accion === 'atajos') {
        window.setTimeout(() => {
          dialogo!.close();
          abrirModal('modal-atajos');
        }, 1200);
      }
    } catch {
      pensando.remove();
      const error = tx('asistente.error');
      agregar('bot', error);
      retroalimentar(enviar, 'error', error);
    }
  }

  function abrirPanel(): void {
    if (dialogo!.open || document.querySelector('[data-evaluacion]')) return;
    dialogo!.showModal();
    campo.focus();
  }

  for (const b of botones) b.addEventListener('click', () => { abrir = b; abrirPanel(); });
  document.addEventListener('atajo:asistente', abrirPanel);
  dialogo.querySelector('[data-asistente-cerrar]')?.addEventListener('click', () => {
    dialogo.close();
    retroalimentar(null, 'cancelacion', tx('asistente.cerrado'));
  });
  dialogo.addEventListener('cancel', () => retroalimentar(null, 'cancelacion', tx('asistente.cerrado')));
  // Clic en el fondo (fuera del panel) también cierra.
  dialogo.addEventListener('click', (e) => {
    if (e.target !== dialogo) return;
    const caja = dialogo.getBoundingClientRect();
    const dentro = e.clientX >= caja.left && e.clientX <= caja.right && e.clientY >= caja.top && e.clientY <= caja.bottom;
    if (!dentro) {
      dialogo.close();
      retroalimentar(null, 'cancelacion', tx('asistente.cerrado'));
    }
  });
  dialogo.addEventListener('close', () => {
    sintesis?.cancel();
    reconocedor?.abort();
    if (!document.querySelector('#modal-atajos[open]')) abrir.focus();
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const texto = campo.value.trim();
    if (!texto) {
      campo.focus();
      return;
    }
    void preguntar(texto);
  });
  sugerencias.addEventListener('click', (e) => {
    const chip = (e.target as Element).closest<HTMLButtonElement>('.chip-sug');
    if (chip) void preguntar(chip.textContent ?? '');
  });
  mensajes.addEventListener('click', (e) => {
    const chip = (e.target as Element).closest<HTMLButtonElement>('.chip-sug');
    if (chip) void preguntar(chip.textContent ?? '');
  });
}
