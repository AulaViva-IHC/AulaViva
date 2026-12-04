// "AulaViva hoy" del panel de acceso (login y registro): cursos del catálogo, clases y certificados
// emitidos, de la base (/api/aulaviva). Se carga aparte del formulario: si falla, solo esta parte
// muestra el estado parcial con "Reconectar".
import { ponerEstado, estaOcupado } from './boton';
import { $, $$, completarCarga, simulacion } from './util';
import { idiomaUI } from './textos';
import { LOCALE } from '../i18n';

type Cifras = Record<'cursos' | 'clases' | 'certificados', number>;

export function iniciarCifras(): void {
  const caja = $<HTMLElement>('[data-cifras]');
  const cargando = $<HTMLElement>('[data-cifras-cargando]', caja);
  const lista = $<HTMLUListElement>('[data-cifras-lista]', caja);
  const error = $<HTMLElement>('[data-cifras-error]', caja);
  const reconectar = $<HTMLButtonElement>('[data-accion="reconectar"]', error);
  const formato = new Intl.NumberFormat(LOCALE[idiomaUI()]);

  async function cargar(fallar: boolean): Promise<void> {
    caja.setAttribute('aria-busy', 'true');
    error.hidden = true;
    lista.hidden = true;
    cargando.hidden = false;
    const inicio = performance.now();
    try {
      const r = await fetch(`/api/aulaviva${fallar ? '?simular=fallo' : ''}`, { signal: AbortSignal.timeout(10000) });
      if (!r.ok) throw new Error(String(r.status));
      const cifras = (await r.json()) as Cifras;
      await completarCarga(inicio);
      for (const el of $$<HTMLElement>('[data-cifra]', lista)) el.textContent = formato.format(cifras[el.dataset.cifra as keyof Cifras] ?? 0);
      lista.hidden = false;
    } catch {
      await completarCarga(inicio);
      error.hidden = false;
    } finally {
      cargando.hidden = true;
      caja.setAttribute('aria-busy', 'false');
    }
  }

  reconectar.addEventListener('click', async () => {
    if (estaOcupado(reconectar)) return;
    ponerEstado(reconectar, 'cargando');
    await cargar(false);
    ponerEstado(reconectar, 'normal');
  });

  void cargar(simulacion() === 'parcial');
}
