// Menú "Tema" (MenuTema.astro): Claro / Oscuro / Alto contraste / Daltonismo, sin recargar la página.
// Al elegir:
//   1. <html data-tema="…">: tokens.css (oscuro, daltonismo) y contraste.css hacen el resto;
//   2. cookie "tema" (1 año, SameSite=Lax, path=/): la próxima página ya llega así desde el servidor
//      (middleware.ts → Astro.locals.tema → Publico.astro), sin parpadeo;
//   3. todos los menús de tema de la página quedan iguales (valor del botón + aria-checked);
//   4. confirma con la firma de Éxito: "Tema: Oscuro" (visual + earcon + vibración + aria-live).
// Sin cookie manda el sistema (script en línea de Publico.astro, que avisa con "tema:cambio").
// Teclado, foco y cierre: src/scripts/menu-opciones.ts.
import { COOKIE_TEMA, esTema, type Tema } from '../lib/tema';
import { ponerEstado } from './boton';
import { retroalimentar } from './multimodal';
import { iniciarMenu, marcarOpcion } from './menu-opciones';
import { ESPERA_EXITO_MS, esperar } from './util';

export const EVENTO_TEMA = 'tema:cambio';
const UN_ANO_S = 60 * 60 * 24 * 365;
const SELECTOR = '[data-menu-op="tema"]';

export function temaActual(): Tema {
  const valor = document.documentElement.dataset.tema;
  return esTema(valor) ? valor : 'claro';
}

/** Deja todos los menús de tema con la opción actual marcada (el valor del botón sale de <html data-tema>, ver MenuTema.astro). */
function sincronizar(): void {
  const tema = temaActual();
  for (const grupo of document.querySelectorAll<HTMLElement>(SELECTOR)) marcarOpcion(grupo, tema);
}

function aplicar(tema: Tema): void {
  const html = document.documentElement;
  html.dataset.tema = tema;
  html.dataset.temaElegido = ''; // desde ahora manda la elección, no la preferencia del sistema
  document.cookie = `${COOKIE_TEMA}=${tema}; Max-Age=${UN_ANO_S}; Path=/; SameSite=Lax`;
  // La cookie de la Act. 18 ya no se usa: se borra para que no vuelva a mandar
  document.cookie = 'contraste=; Max-Age=0; Path=/; SameSite=Lax';
  sincronizar();
}

let escuchando = false;

export function iniciarTema(grupo: HTMLElement): void {
  if (!escuchando) {
    escuchando = true;
    document.addEventListener(EVENTO_TEMA, sincronizar);
  }
  sincronizar(); // p. ej. oscuro por prefers-color-scheme, sin cookie
  iniciarMenu(grupo, async (valor, boton) => {
    if (!esTema(valor)) return;
    aplicar(valor);
    const nombre = grupo.querySelector<HTMLElement>(`[data-tema-valor="${valor}"]`)?.textContent ?? valor;
    retroalimentar(boton, 'exito', `${boton.dataset.etiqueta ?? 'Tema'}: ${nombre}`);
    await esperar(ESPERA_EXITO_MS);
    ponerEstado(boton, 'normal');
  });
}
