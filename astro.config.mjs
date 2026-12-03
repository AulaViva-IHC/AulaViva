// @ts-check
import { defineConfig } from 'astro/config';
import node from '@astrojs/node';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  output: 'server',
  adapter: node({ mode: 'standalone' }),
  // Astro 7 compacta el HTML estilo JSX y borra espacios entre etiquetas en línea;
  // usamos el comportamiento clásico para que los textos se vean como se escriben.
  compressHTML: true,
  server: { port: 4321 },
  // Tailwind CSS v4 con su plugin oficial de Vite; la entrada es src/styles/global.css (importada en Publico.astro).
  vite: { plugins: [tailwindcss()] },
});
