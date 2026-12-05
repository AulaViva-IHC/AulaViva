// GET /manifest.webmanifest → manifiesto de la PWA (se genera al construir: es un archivo estático).
// theme_color y background_color se leen de tokens.css (tema Claro), así no se copian colores a mano.
import type { APIRoute } from 'astro';
import { readFileSync } from 'node:fs';
import { t } from '../i18n';

export const prerender = true;

// Se lee el archivo tal cual (sin pasar por Vite/Tailwind); el build corre en la raíz del proyecto.
const tokens = readFileSync('src/styles/tokens.css', 'utf8');

/** Primer valor de la variable en tokens.css (el bloque :root del tema Claro va primero). */
function token(nombre: string): string {
  const m = tokens.match(new RegExp(`--${nombre}:\\s*(#[0-9a-fA-F]{3,8})`));
  if (!m) throw new Error(`manifest: falta --${nombre} en tokens.css`);
  return m[1]!;
}

export const GET: APIRoute = ({ site }) => {
  // Con URL pública (site = SITE_URL o RENDER_EXTERNAL_URL, ver astro.config.mjs) id, start_url y scope van
  // absolutos con el dominio de producción; en local quedan relativos ("/"), que el navegador resuelve igual.
  const raiz = site ? new URL('/', site).href : '/';
  const manifiesto = {
    name: 'AulaViva',
    short_name: 'AulaViva',
    description: t('es', 'meta.descripcion'),
    id: raiz,
    start_url: raiz,
    scope: raiz,
    display: 'standalone',
    orientation: 'any',
    lang: 'es',
    dir: 'ltr',
    theme_color: token('indigo'),
    background_color: token('paper'),
    categories: ['education'],
    icons: [
      { src: '/iconos/icono-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/iconos/icono-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/iconos/icono-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
  return new Response(JSON.stringify(manifiesto, null, 2), {
    headers: { 'Content-Type': 'application/manifest+json; charset=utf-8' },
  });
};
