// @ts-check
import { defineConfig } from 'astro/config';
import node from '@astrojs/node';
import tailwindcss from '@tailwindcss/vite';
import preact from '@astrojs/preact';
import pwa from './src/pwa/integracion.mjs';

// URL pública de producción: SITE_URL (dominio propio) o RENDER_EXTERNAL_URL (Render la define al construir y al
// ejecutar, p. ej. https://aulaviva.onrender.com). En local no hay ninguna y todo queda como siempre.
const urlPublica = process.env.SITE_URL || process.env.RENDER_EXTERNAL_URL || undefined;
const dominio = urlPublica ? new URL(urlPublica) : undefined;

export default defineConfig({
  output: 'server',
  // Con URL pública: Astro.site para enlaces absolutos (manifest, QR y PDF del certificado).
  site: urlPublica,
  // Detrás del proxy HTTPS de Render la app recibe http:// interno. Con allowedDomains Astro confía en
  // X-Forwarded-Proto / -Host / -For SOLO para este dominio: Astro.url sale https://<dominio> (origin de la
  // YouTube IFrame API, QR del certificado), checkOrigin no rechaza los POST y la IP del límite de intentos es la real.
  security: dominio ? { checkOrigin: true, allowedDomains: [{ protocol: 'https', hostname: dominio.hostname }] } : { checkOrigin: true },
  adapter: node({ mode: 'standalone' }),
  // Astro 7 compacta el HTML estilo JSX y borra espacios entre etiquetas en línea;
  // usamos el comportamiento clásico para que los textos se vean como se escriben.
  compressHTML: true,
  server: { port: 4321 },
  // Tailwind CSS v4 con su plugin oficial de Vite; la entrada es src/styles/global.css (importada en Publico.astro).
  vite: { plugins: [tailwindcss()] },
  // Islas con hidratación selectiva (client:idle / client:visible): solo Preact y solo en src/components/islas/.
  // PWA: escribe dist/client/sw.js al terminar el build (src/pwa/sw.js + versión + app shell, con el JS de las islas).
  integrations: [preact({ include: ['**/components/islas/*.tsx'] }), pwa()],
});
