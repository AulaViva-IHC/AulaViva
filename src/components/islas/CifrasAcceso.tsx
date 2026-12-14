// Isla "AulaViva hoy" del panel de acceso (login y registro): cursos del catálogo, clases y certificados emitidos,
// de la base (GET /api/aulaviva). Se usa con client:visible desde PanelAcceso.astro: el JS se descarga e hidrata
// solo cuando la tarjeta entra en pantalla (IntersectionObserver). En escritorio está al pie del panel índigo; en
// móvil (< 900 px) la tarjeta está oculta (max-md:hidden), nunca entra en pantalla y el celular no descarga este JS
// ni pide /api/aulaviva.
// 5 estados: cargando (skeleton, lo pinta el servidor), ideal (cifras), parcial ("No se pudo cargar esta parte" +
// "Reconectar": el formulario sigue funcionando). EstadoParcial.astro llega como slot (mismo HTML de siempre).
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { estaOcupado, ponerEstado } from '../../scripts/boton';
import { completarCarga, simulacion } from '../../scripts/util';

type Clave = 'cursos' | 'clases' | 'certificados';
type Cifras = Record<Clave, number>;
const CLAVES: Clave[] = ['cursos', 'clases', 'certificados'];

interface Props {
  /** Locale de Intl del idioma de la interfaz (es-PE, quz-PE, en-US). */
  locale: string;
  textos: Record<'titulo' | Clave, string>;
  parcial?: ComponentChildren;
}

export default function CifrasAcceso({ locale, textos, parcial }: Props) {
  const caja = useRef<HTMLElement>(null);
  const [estado, setEstado] = useState<'cargando' | 'ideal' | 'error'>('cargando');
  const [cifras, setCifras] = useState<Cifras | null>(null);

  async function cargar(fallar: boolean): Promise<void> {
    setEstado('cargando');
    const inicio = performance.now();
    try {
      const r = await fetch(`/api/aulaviva${fallar ? '?simular=fallo' : ''}`, { signal: AbortSignal.timeout(10000) });
      if (!r.ok) throw new Error(String(r.status));
      const datos = (await r.json()) as Cifras;
      await completarCarga(inicio);
      setCifras(datos);
      setEstado('ideal');
    } catch {
      await completarCarga(inicio);
      setEstado('error');
    }
  }

  // El estado parcial (EstadoParcial.astro) es HTML del servidor dentro del slot: se muestra y se escucha aquí.
  const error = () => caja.current?.querySelector<HTMLElement>('[data-cifras-error]') ?? null;
  useEffect(() => {
    const e = error();
    if (e) e.hidden = estado !== 'error';
  }, [estado]);

  useEffect(() => {
    const reconectar = error()?.querySelector<HTMLButtonElement>('[data-accion="reconectar"]');
    const alReconectar = async () => {
      if (!reconectar || estaOcupado(reconectar)) return;
      ponerEstado(reconectar, 'cargando');
      await cargar(false);
      ponerEstado(reconectar, 'normal');
    };
    reconectar?.addEventListener('click', alReconectar);
    void cargar(simulacion() === 'parcial');
    return () => reconectar?.removeEventListener('click', alReconectar);
  }, []);

  const formato = new Intl.NumberFormat(locale);

  return (
    <section
      ref={caja}
      class="semana flex flex-col gap-e3 p-e4 rounded-tarjeta bg-indigo2 max-md:hidden"
      aria-labelledby="cifras-titulo"
      aria-busy={estado === 'cargando'}
      data-cifras=""
    >
      <h3 id="cifras-titulo" class="semana__titulo text-cuerpo font-bold">{textos.titulo}</h3>

      <ul class="semana__lista flex flex-col gap-e2 m-0 p-0 list-none [&[hidden]]:hidden" data-cifras-cargando="" aria-hidden="true" hidden={estado !== 'cargando'}>
        {CLAVES.map((c) => (
          <li key={c} class="semana__fila flex items-center justify-between gap-e3 min-h-10">
            <span class="skeleton semana__sk-texto w-[60%] h-4" />
            <span class="skeleton semana__sk-badge w-12 h-6 rounded-control" />
          </li>
        ))}
      </ul>

      <ul class="semana__lista flex flex-col gap-e2 m-0 p-0 list-none [&[hidden]]:hidden" data-cifras-lista="" hidden={estado !== 'ideal'}>
        {CLAVES.map((c) => (
          <li key={c} class="semana__fila flex items-center justify-between gap-e3 min-h-10">
            <span class="[color:rgb(255_255_255_/_0.9)]">{textos[c]}</span>
            <strong class="text-h2 font-extrabold text-blanco" data-cifra={c}>{cifras ? formato.format(cifras[c] ?? 0) : null}</strong>
          </li>
        ))}
      </ul>

      {parcial}
    </section>
  );
}
