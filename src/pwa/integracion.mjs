// Integración de Astro para la PWA: al terminar `npm run build` escribe dist/client/sw.js desde src/pwa/sw.js,
// con la versión (huella de los archivos publicados) y la lista del app shell que se guarda al instalar.
// Si cambia cualquier CSS, JS o el propio service worker, cambia la versión: el navegador instala el nuevo,
// la página muestra "Hay una nueva versión" y, al activarse, se borran las cachés de la versión anterior.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

function archivos(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((x) => (x.isDirectory() ? archivos(join(dir, x.name)) : [join(dir, x.name)]));
}

// Fuentes: solo los alfabetos que usa la interfaz (latín y latín extendido); las demás se guardan si se piden.
const FUENTE_UTIL = /inter-(latin|latin-ext)-wght-normal.*\.woff2$/;

export default function pwa() {
  let cliente;
  return {
    name: 'aulaviva-pwa',
    hooks: {
      'astro:config:done': ({ config }) => {
        cliente = fileURLToPath(config.build.client);
      },
      'astro:build:done': ({ logger }) => {
        const servidas = archivos(cliente).map((f) => '/' + relative(cliente, f).split(sep).join('/'));
        const shell = servidas.filter(
          (u) =>
            (u.startsWith('/_astro/') && (/\.(css|js)$/.test(u) || FUENTE_UTIL.test(u))) ||
            u.startsWith('/iconos/') ||
            u === '/favicon.svg' ||
            u === '/manifest.webmanifest',
        );
        const precache = [...shell.sort(), '/sin-red'];
        const fuente = readFileSync(fileURLToPath(new URL('./sw.js', import.meta.url)), 'utf8');
        const huella = createHash('sha256');
        huella.update(fuente);
        for (const u of servidas.sort()) huella.update(u + readFileSync(join(cliente, u)).length);
        huella.update(readFileSync(join(cliente, 'sin-red', 'index.html')));
        const version = huella.digest('hex').slice(0, 12);
        if (!fuente.includes('/* __PRECACHE__ */ []')) throw new Error('sw.js: falta el marcador del app shell');
        const sw = fuente.replace("'__VERSION__'", JSON.stringify(version)).replace('/* __PRECACHE__ */ []', JSON.stringify(precache, null, 2));
        writeFileSync(join(cliente, 'sw.js'), sw);
        logger.info(`sw.js versión ${version} · ${precache.length} archivos en el app shell`);
      },
    },
  };
}
