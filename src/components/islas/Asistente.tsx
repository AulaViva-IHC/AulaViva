// Isla del asistente de ayuda (heurística de Nielsen: ayuda y documentación). Se usa con client:idle desde
// components/Asistente.astro: el servidor pinta el botón "Ayuda" y el <dialog> completos (mismo HTML de siempre) y
// el navegador descarga Preact + este componente cuando queda libre (requestIdleCallback), porque nadie lo usa en
// el primer segundo. Si la persona pulsa "Ayuda", el botón de la barra del admin o Alt+P antes de eso, el puente en
// línea de Asistente.astro abre el mismo <dialog> al instante y deja anotado lo pendiente (window.__asistente).
//   - <dialog> con showModal(): foco atrapado, Esc o clic en el fondo cierran (firma de Cancelación) y el foco
//     vuelve al botón que lo abrió.
//   - Mensajes en role="log" (aria-live polite): el lector oye cada respuesta. POST /api/asistente.
//   - Micrófono: Web Speech API en es-PE o en-US (en quechua solo texto; si el navegador no puede, no aparece).
//   - Voz: speechSynthesis lee cada respuesta, con botón para silenciarla (localStorage aulaviva:asistenteVoz).
// Los íconos y el botón Enviar (BotonMultimodal) llegan como slots de Astro: HTML idéntico al de los .astro.
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { procesar, retroalimentar } from '../../scripts/multimodal';
import { estaOcupado, ponerEstado } from '../../scripts/boton';
import { abrirModal } from '../../scripts/modal';
import { guardarLocal, leerLocal, pedirJSON } from '../../scripts/util';

/** Textos ya traducidos en el servidor (t() con el idioma de la interfaz y el modo estrés). */
export type TextosAsistente = Record<
  | 'boton' | 'abrirTooltip' | 'titulo' | 'leerEnVoz' | 'silenciar' | 'cerrar' | 'cerrarTooltip' | 'conversacion'
  | 'sugerencias' | 'etiqueta' | 'placeholder' | 'hablar' | 'dejarDeHablar' | 'atajos' | 'vozActivada'
  | 'vozSilenciada' | 'avisoVoz' | 'soloTextoQuechua' | 'micSinPermiso' | 'micSinRed' | 'micSinVoz' | 'micNoHay'
  | 'micFallo' | 'escuchando' | 'pensando' | 'error' | 'cerrado',
  string
>;

interface Props {
  idioma: string;
  bienvenida: string;
  sugerencias: string[];
  textos: TextosAsistente;
  iconoAbrir?: ComponentChildren;
  iconoTitulo?: ComponentChildren;
  iconoVolumen?: ComponentChildren;
  iconoSilencio?: ComponentChildren;
  iconoCerrar?: ComponentChildren;
  iconoMic?: ComponentChildren;
  botonEnviar?: ComponentChildren;
}

interface Enlace { texto: string; href: string; lang?: string }
interface Respuesta { respuesta: string; enlaces: Enlace[]; sugerencias: string[]; accion?: string }
interface Mensaje { id: number; tipo: 'yo' | 'bot'; texto: string; enlaces?: Enlace[]; pensando?: boolean }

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

/** Lo que deja el puente en línea de Asistente.astro mientras la isla aún no está lista. */
interface Puente { listo: boolean; abridor: HTMLElement | null; pendiente: boolean }
declare global {
  interface Window { __asistente?: Puente }
}

const CLAVE_VOZ = 'aulaviva:asistenteVoz';
const LOCALES: Record<string, string> = { es: 'es-PE', en: 'en-US' };
// Mismo texto que tenía Asistente.astro (template literal normal: el HTML recibe msg__enlaces, sin barras).
const MENSAJES_CLASES = `[&_.msg]:max-w-[88%] [&_.msg]:py-e2 [&_.msg]:px-e3 [&_.msg]:rounded-tarjeta [&_.msg]:text-pequeno [&_.msg]:wrap-anywhere [&_.msg--bot]:self-start [&_.msg--bot]:bg-white [&_.msg--yo]:self-end [&_.msg--yo]:bg-indigo-t [&_.msg--yo]:text-indigo-texto [&_.msg\_\_enlaces]:flex [&_.msg\_\_enlaces]:flex-col [&_.msg\_\_enlaces]:gap-e1 [&_.msg\_\_enlaces]:mt-e2 [&_.msg\_\_enlaces_a]:inline-flex [&_.msg\_\_enlaces_a]:items-center [&_.msg\_\_enlaces_a]:gap-e1 [&_.msg\_\_enlaces_a]:min-h-11 [&_.msg\_\_enlaces_a]:font-semibold [&_.msg\_\_enlaces_a]:text-indigo3 [&_.msg--pensando]:text-ink2`;
const CHIPS = String.raw`[&_.chip-sug]:inline-flex [&_.chip-sug]:items-center [&_.chip-sug]:min-h-11 [&_.chip-sug]:py-0 [&_.chip-sug]:px-e3 [&_.chip-sug]:border-0 [&_.chip-sug]:rounded-control [&_.chip-sug]:bg-mint [&_.chip-sug]:text-ink [&_.chip-sug]:text-pequeno [&_.chip-sug]:font-semibold [&_.chip-sug]:cursor-pointer [&_.chip-sug]:text-left [&_.chip-sug:hover]:[transform:scale(1.02)] [&_.chip-sug:active]:[transform:scale(0.97)] motion-reduce:[&_.chip-sug]:[transform:none]!`;

export default function Asistente(props: Props) {
  const { idioma, bienvenida, textos: t } = props;
  const dialogo = useRef<HTMLDialogElement>(null);
  const botonAbrir = useRef<HTMLButtonElement>(null);
  const mensajesRef = useRef<HTMLDivElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const campo = useRef<HTMLInputElement>(null);
  const mic = useRef<HTMLButtonElement>(null);
  const voz = useRef<HTMLButtonElement>(null);
  const abridor = useRef<HTMLElement | null>(null);
  const reconocedor = useRef<Reconocedor | null>(null);
  const siguienteId = useRef(1);

  const [mensajes, setMensajes] = useState<Mensaje[]>([{ id: 0, tipo: 'bot', texto: bienvenida }]);
  const [sugerencias, setSugerencias] = useState(props.sugerencias);
  // Lo que depende del navegador empieza apagado (igual que el HTML del servidor) y se enciende al montar.
  const [conVoz, setConVoz] = useState(false);
  const [leer, setLeer] = useState(true);
  const leerRef = useRef(true);
  leerRef.current = leer;
  const [conMic, setConMic] = useState(false);
  const [escuchando, setEscuchando] = useState(false);
  const [aviso, setAviso] = useState('');
  const avisoBase = useRef('');

  const locale = LOCALES[idioma];
  const sintesis = () => (locale && typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null);
  const Reconocimiento = () => {
    if (!locale) return undefined;
    const w = window as unknown as { SpeechRecognition?: new () => Reconocedor; webkitSpeechRecognition?: new () => Reconocedor };
    return w.SpeechRecognition ?? w.webkitSpeechRecognition;
  };

  // Al montar: capacidades del navegador, botones externos (barra del admin), Alt+P y lo que dejó el puente.
  useEffect(() => {
    if (sintesis()) {
      setConVoz(true);
      setLeer(leerLocal(CLAVE_VOZ) !== 'no');
    }
    if (Reconocimiento()) {
      setConMic(true);
      avisoBase.current = t.avisoVoz;
    } else if (idioma === 'qu') {
      avisoBase.current = t.soloTextoQuechua;
    }
    setAviso(avisoBase.current);

    abridor.current = botonAbrir.current;
    const externos = [...document.querySelectorAll<HTMLElement>('[data-asistente-abrir]')].filter((b) => b !== botonAbrir.current);
    const alPulsarExterno = (e: Event) => abrirPanel(e.currentTarget as HTMLElement);
    for (const b of externos) b.addEventListener('click', alPulsarExterno);
    const alAtajo = () => abrirPanel(abridorVisible());
    document.addEventListener('atajo:asistente', alAtajo);

    const puente = window.__asistente;
    if (puente) {
      puente.listo = true;
      if (puente.abridor) abridor.current = puente.abridor;
      // Si el puente ya abrió el diálogo, sigue abierto; si la persona escribió y envió antes, se envía ahora.
      if (dialogo.current?.open && puente.pendiente) {
        const texto = campo.current?.value.trim() ?? '';
        if (texto) void preguntar(texto);
      }
      puente.pendiente = false;
    }
    return () => {
      for (const b of externos) b.removeEventListener('click', alPulsarExterno);
      document.removeEventListener('atajo:asistente', alAtajo);
    };
  }, []);

  // Cada mensaje nuevo baja la conversación hasta el final.
  useEffect(() => {
    const m = mensajesRef.current;
    if (m) m.scrollTop = m.scrollHeight;
  }, [mensajes]);

  /** El botón que se ve: el flotante o, en el admin, el de la barra superior (el flotante se oculta por CSS). */
  function abridorVisible(): HTMLElement {
    const todos = [...document.querySelectorAll<HTMLElement>('[data-asistente-abrir]')];
    return todos.find((b) => b.getClientRects().length > 0) ?? botonAbrir.current ?? todos[0];
  }

  function abrirPanel(desde?: HTMLElement): void {
    const d = dialogo.current;
    if (!d || d.open || document.querySelector('[data-evaluacion]')) return;
    if (desde) abridor.current = desde;
    d.showModal();
    campo.current?.focus();
  }

  function cerrarConFirma(): void {
    dialogo.current?.close();
    retroalimentar(null, 'cancelacion', t.cerrado);
  }

  function decir(texto: string): void {
    const s = sintesis();
    if (!s || !leerRef.current || !locale) return;
    s.cancel();
    const u = new SpeechSynthesisUtterance(texto);
    u.lang = locale;
    s.speak(u);
  }

  function alternarVoz(): void {
    const nuevo = !leer;
    setLeer(nuevo);
    guardarLocal(CLAVE_VOZ, nuevo ? null : 'no');
    if (!nuevo) sintesis()?.cancel();
    const boton = voz.current!;
    retroalimentar(boton, 'exito', nuevo ? t.vozActivada : t.vozSilenciada);
    window.setTimeout(() => ponerEstado(boton, 'normal'), 600);
  }

  function errorDeMic(mensaje: string): void {
    setAviso(mensaje);
    retroalimentar(mic.current, 'error', mensaje);
    campo.current?.focus();
  }

  function escuchar(): void {
    const R = Reconocimiento();
    if (!R || !locale) return;
    sintesis()?.cancel();
    const r = new R();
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
      if (campo.current) campo.current.value = texto;
    };
    r.onerror = (e) => {
      const mensaje =
        e.error === 'not-allowed' || e.error === 'service-not-allowed'
          ? t.micSinPermiso
          : e.error === 'network'
            ? t.micSinRed
            : e.error === 'no-speech'
              ? t.micSinVoz
              : e.error === 'audio-capture'
                ? t.micNoHay
                : t.micFallo;
      // El mensaje queda escrito bajo el campo (no solo se anuncia) y el foco vuelve al campo para escribir.
      errorDeMic(mensaje);
    };
    r.onend = () => {
      reconocedor.current = null;
      setEscuchando(false);
      campo.current?.focus();
      if (final.trim()) void preguntar(final.trim());
    };
    reconocedor.current = r;
    setEscuchando(true);
    setAviso(avisoBase.current);
    try {
      r.start();
      retroalimentar(null, 'exito-suave', t.escuchando);
    } catch {
      reconocedor.current = null;
      setEscuchando(false);
      errorDeMic(t.micFallo);
    }
  }

  function agregar(m: Omit<Mensaje, 'id'>): number {
    const id = siguienteId.current++;
    setMensajes((lista) => [...lista, { ...m, id }]);
    return id;
  }
  const quitar = (id: number) => setMensajes((lista) => lista.filter((m) => m.id !== id));

  async function preguntar(texto: string): Promise<void> {
    const enviar = form.current?.querySelector<HTMLButtonElement>('button[type=submit]');
    if (!texto || !enviar || estaOcupado(enviar)) return;
    agregar({ tipo: 'yo', texto });
    if (campo.current) campo.current.value = '';
    procesar(enviar);
    const pensando = agregar({ tipo: 'bot', texto: t.pensando, pensando: true });
    try {
      const { respuesta, datos } = await pedirJSON<Respuesta>('/api/asistente', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ texto }),
      });
      quitar(pensando);
      if (!respuesta.ok) throw new Error(String(respuesta.status));
      agregar({ tipo: 'bot', texto: datos.respuesta, enlaces: datos.enlaces });
      setSugerencias((datos.sugerencias ?? []).slice(0, 4));
      ponerEstado(enviar, 'normal');
      decir(datos.respuesta);
      if (datos.accion === 'atajos') {
        window.setTimeout(() => {
          dialogo.current?.close();
          abrirModal('modal-atajos');
        }, 1200);
      }
    } catch {
      quitar(pensando);
      agregar({ tipo: 'bot', texto: t.error });
      retroalimentar(enviar, 'error', t.error);
    }
  }

  function alEnviar(e: Event): void {
    e.preventDefault();
    const texto = campo.current?.value.trim() ?? '';
    if (!texto) {
      campo.current?.focus();
      return;
    }
    void preguntar(texto);
  }

  function alPulsarChip(e: MouseEvent): void {
    const chip = (e.target as Element).closest<HTMLButtonElement>('.chip-sug');
    if (chip) void preguntar(chip.textContent ?? '');
  }

  // Clic en el fondo (fuera del panel) también cierra.
  function alPulsarDialogo(e: MouseEvent): void {
    const d = dialogo.current!;
    if (e.target !== d) return;
    const caja = d.getBoundingClientRect();
    const dentro = e.clientX >= caja.left && e.clientX <= caja.right && e.clientY >= caja.top && e.clientY <= caja.bottom;
    if (!dentro) cerrarConFirma();
  }

  function alCerrar(): void {
    sintesis()?.cancel();
    reconocedor.current?.abort();
    if (!document.querySelector('#modal-atajos[open]')) (abridor.current ?? botonAbrir.current)?.focus();
  }

  const etiquetaVoz = leer ? t.silenciar : t.leerEnVoz;
  const etiquetaMic = escuchando ? t.dejarDeHablar : t.hablar;

  return (
    <>
      <button
        ref={botonAbrir}
        type="button"
        class="asistente__abrir relative inline-flex items-center justify-center gap-e2 min-h-14 py-0 pr-e4 pl-e3 max-sm:w-12 max-sm:min-h-12 max-sm:p-0 border-2 border-borde-control rounded-[999px] bg-indigo text-blanco font-bold cursor-pointer shadow-2 [transition:transform_var(--t-rapido)_ease-out,box-shadow_var(--t-rapido)_ease-out] hover:[transform:scale(1.02)] active:[transform:scale(0.97)] [html:has([data-evaluacion])_&]:hidden [html:has([data-asistente-barra])_&]:hidden motion-reduce:hover:[transform:none] motion-reduce:active:[transform:none]"
        aria-label={t.boton}
        aria-haspopup="dialog"
        aria-controls="asistente"
        aria-keyshortcuts="Alt+P"
        title={t.abrirTooltip}
        data-asistente-abrir=""
        onClick={(e) => abrirPanel(e.currentTarget)}
      >
        {props.iconoAbrir}
        <span class="max-sm:sr-only">{t.boton}</span>
      </button>

      <dialog
        ref={dialogo}
        id="asistente"
        class="asistente fixed m-0 inset-auto right-e3 bottom-e3 w-[min(420px,calc(100vw_-_32px))] h-[min(640px,calc(100dvh_-_32px))] max-h-[calc(100dvh_-_32px)] p-0 border-0 rounded-tarjeta bg-white text-ink [box-shadow:0_24px_64px_rgb(23_21_59_/_0.28)] backdrop:[background:rgb(23_21_59_/_0.35)] [&[open]]:flex [&[open]]:flex-col [&[open]]:[animation:modal-entra_var(--t-medio)_var(--curva-entrada)] [:root[data-tema=contraste]_&[open]]:[animation-name:modal-entra-quieto] motion-reduce:[&[open]]:[animation:modal-entra-quieto_var(--t-medio)_linear]! max-[480px]:right-2 max-[480px]:bottom-2 max-[480px]:w-[calc(100vw_-_16px)] max-[480px]:h-[calc(100dvh_-_16px)]"
        aria-labelledby="asistente-titulo"
        data-asistente=""
        onCancel={() => retroalimentar(null, 'cancelacion', t.cerrado)}
        onClose={alCerrar}
        onClick={alPulsarDialogo}
      >
        <header class="oscuro flex items-center gap-e2 py-e2 pr-e2 pl-e4 bg-indigo text-blanco rounded-t-tarjeta">
          {props.iconoTitulo}
          <h2 id="asistente-titulo" class="flex-1 text-cuerpo font-bold">{t.titulo}</h2>
          <button
            ref={voz}
            type="button"
            class="asistente__voz grid place-items-center w-11 h-11 border-0 rounded-control bg-transparent text-blanco cursor-pointer hover:[background:rgb(255_255_255_/_0.12)] [&[hidden]]:hidden"
            aria-pressed={leer}
            aria-label={conVoz ? etiquetaVoz : t.leerEnVoz}
            title={conVoz ? etiquetaVoz : t.leerEnVoz}
            data-asistente-voz=""
            hidden={!conVoz}
            onClick={alternarVoz}
          >
            <span class="[[aria-pressed=false]>&]:hidden">{props.iconoVolumen}</span>
            <span class="[[aria-pressed=true]>&]:hidden">{props.iconoSilencio}</span>
          </button>
          <button
            type="button"
            class="grid place-items-center w-11 h-11 border-0 rounded-control bg-transparent text-blanco cursor-pointer hover:[background:rgb(255_255_255_/_0.12)]"
            aria-label={t.cerrar}
            title={t.cerrarTooltip}
            data-asistente-cerrar=""
            onClick={cerrarConFirma}
          >
            {props.iconoCerrar}
          </button>
        </header>

        <div
          ref={mensajesRef}
          class={`asistente__mensajes flex-1 min-h-0 overflow-y-auto flex flex-col gap-e3 p-e3 bg-paper ${MENSAJES_CLASES} ${CHIPS}`}
          role="log"
          aria-live="polite"
          aria-relevant="additions"
          aria-label={t.conversacion}
          tabindex={0}
          data-asistente-mensajes=""
          onClick={alPulsarChip}
        >
          {mensajes.map((m) =>
            m.id === 0 ? (
              <p key={m.id} class="msg msg--bot">{m.texto}</p>
            ) : (
              <div key={m.id} class={`msg msg--${m.tipo}${m.pensando ? ' msg--pensando' : ''}`} aria-hidden={m.pensando ? 'true' : undefined}>
                <p>{m.texto}</p>
                {m.enlaces?.length ? (
                  <ul class="msg__enlaces m-0 p-0 list-none">
                    {m.enlaces.map((e) => (
                      <li key={e.href}>
                        <a href={e.href} lang={e.lang}>{`${e.texto} →`}</a>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ),
          )}
        </div>

        <div class={`asistente__sugerencias flex flex-wrap gap-e2 px-e3 pt-e2 bg-white [&:empty]:hidden ${CHIPS}`} role="group" aria-label={t.sugerencias} data-asistente-sugerencias="" onClick={alPulsarChip}>
          {sugerencias.map((s) => (
            <button key={s} type="button" class="chip-sug">{s}</button>
          ))}
        </div>

        <form ref={form} class="flex flex-col gap-e1 p-e3 bg-white rounded-b-tarjeta" data-asistente-form="" novalidate onSubmit={alEnviar}>
          <label for="asistente-texto" class="text-pequeno font-semibold">{t.etiqueta}</label>
          <div class="flex flex-wrap items-center gap-e2">
            <input
              ref={campo}
              id="asistente-texto"
              type="text"
              maxlength={300}
              autocomplete="off"
              enterkeyhint="send"
              class="basis-full min-w-0 h-control px-e3 border-2 border-borde-control rounded-control bg-paper text-ink [font:inherit] outline-none focus:border-indigo3 focus:shadow-anillo"
              placeholder={t.placeholder}
              aria-describedby="asistente-aviso-voz"
              data-asistente-texto=""
            />
            <button
              ref={mic}
              type="button"
              class="asistente__mic tooltip tooltip--arriba tooltip--inicio grid place-items-center flex-none w-12 h-12 border-0 rounded-control bg-mint text-ink cursor-pointer [&[hidden]]:hidden [&[aria-pressed=true]]:bg-red-t [&[aria-pressed=true]]:text-red"
              aria-pressed={escuchando}
              aria-label={etiquetaMic}
              data-tooltip={etiquetaMic}
              data-asistente-mic=""
              hidden={!conMic}
              onClick={() => (reconocedor.current ? reconocedor.current.stop() : escuchar())}
            >
              {props.iconoMic}
            </button>
            {props.botonEnviar}
          </div>
          <p id="asistente-aviso-voz" class="text-nota text-ink2 [&:empty]:hidden" data-asistente-aviso="">{aviso || null}</p>
          <button type="button" class="enlace self-start min-h-11 text-pequeno" aria-keyshortcuts="Control+/" data-abrir-atajos="">
            {t.atajos}
          </button>
        </form>
      </dialog>
    </>
  );
}
