# Trabajo en equipo — AulaViva

## Quién hace qué

Desde que el PR #2 (parte de administrador) entró a `main`, **Gonzalo hace todos los cambios**.

| Integrante | Rama | Uso |
|---|---|---|
| **Gonzalo** | `estudiante` | Todo el proyecto: estudiante, administrador y archivos compartidos |
| **Noel** | `admin` | Solo para terminar las correcciones de su PR #2 |

### Gonzalo — rama `estudiante`
La rama `estudiante` tiene todo el proyecto. Gonzalo puede cambiar **cualquier archivo**:

- Estudiante: páginas, scripts de `src/scripts/` y APIs de `src/pages/api/`.
- Administrador: `src/pages/admin/`, `src/pages/api/admin/`, `src/scripts/admin-*.ts`, `src/scripts/crear-curso.ts`, `src/layouts/Admin.astro`.
- Compartidos: `src/lib/`, `src/styles/`, `src/components/`, `src/i18n/*.json`, `src/middleware.ts`, `src/scripts/multimodal.ts`.

### Noel — rama `admin`
Queda solo para cerrar las correcciones pendientes del PR #2. Las actividades nuevas no se hacen en esta rama.

## Cada actividad se aplica a todo el sistema

Toda actividad nueva se aplica en los **dos lados**:

- **Estudiante:** `/`, `/catalogo`, `/cursos/[slug]`, `/inicio`, `/mis-cursos`, `/clase/[id]`, `/evaluacion/[id]`, `/resultado/[id]`, `/certificados`, `/verificar`, `/notificaciones`.
- **Administrador:** `/admin`, `/admin/cursos`, `/admin/cursos/nuevo`, `/admin/usuarios`, `/admin/certificados`.
- **Incluidas sus versiones en `/estados`** (solo desarrollo), también las de administrador: `/estados?p=admin-panel`, `admin-cursos`, `admin-usuarios` y `admin-certificados`.

Al planificar una actividad se escribe por separado **qué cambia en estudiante** y **qué cambia en administrador**.

## Flujo de cada actividad

Antes de empezar:

```bash
git switch estudiante
git pull origin main
```

Al terminar:

```bash
npm run build
npx astro check          # sin errores
git add .
git commit -m "Act. N: descripción del cambio"   # o "Estudiante: …"
git push
```

Luego abre un **Pull Request** en GitHub de `estudiante` hacia `main`.

## Reglas

- **Nada de push directo a `main`.** Todo entra por Pull Request desde `estudiante`.
- Commits en español con prefijo **`Estudiante:`** o **`Act. N:`** (Noel usa `Admin:` solo para las correcciones de su PR #2).
- Sin coautores de IA en los commits (no agregar líneas `Co-Authored-By` de asistentes).
- `npm run build` y `npx astro check` deben pasar antes de cada push.

## Configuración para un integrante nuevo

```bash
git clone https://github.com/AulaViva-IHC/AulaViva.git
cd AulaViva
npm install
git switch estudiante
```

1. Copia `.env.example` como `.env`:
   ```bash
   cp .env.example .env
   ```
2. Genera tu `SESSION_SECRET` con el comando que trae el archivo y pégalo en `.env`:
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
3. Completa en `.env` los datos de tu MySQL 8 (`DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`; `DB_NAME=aulaviva`) y crea la base con los cursos y los usuarios de prueba:
   ```bash
   npm run db:setup
   ```
   Ejecuta en orden `db/00_schema.sql`, `db/01_cursos_clases.sql`, `db/02_usuarios_inscripciones.sql`, `db/03_cursos_quechua.sql`, `db/04_titulos_quechua.sql`, `db/05_cursos_ingles.sql`, `db/06_evaluaciones.sql`, `db/07_evaluaciones_modulo.sql`, `db/08_usabilidad.sql` y `db/09_niveles.sql` (**borra la base `aulaviva` si ya existe**). El 03 agrega `resumen_qu` y `descripcion_qu` a `cursos`: el resumen y la descripción de los 30 cursos en quechua. El 04 agrega `titulo_qu`: el título de los 30 cursos en quechua (los nombres propios como Python, Figma, Excel o Git quedan igual). El 05 agrega `titulo_en`, `resumen_en` y `descripcion_en`: el título, el resumen y la descripción de los 30 cursos en inglés. El 06 carga la evaluación final de los 30 cursos (5 preguntas con 4 opciones cada una; nota mínima 14/20, 3 intentos) y agrega `preguntas.clase_id`, la clase de la que sale cada pregunta (Resultado la usa para "Repasa la clase X.Y"). El 07 agrega una evaluación por módulo (103, con 3 preguntas cada una y 60 s por pregunta) y cambia el esquema: `evaluaciones.modulo_id` (NULL = evaluación final del curso; con valor = evaluación de ese módulo), `evaluaciones.tiempo_pregunta_seg`, `evaluaciones.curso_id` deja de ser único e `intentos_evaluacion.evaluacion_id` (NOT NULL, único con usuario y número). La aplicación busca la evaluación final con `modulo_id IS NULL`. El 08 agrega lo de usabilidad: `usuarios.activo` (el administrador desactiva y reactiva cuentas), `vistas_video` (los segundos del video realmente vistos: para completar una clase hay que ver el 70 %), el orden al azar y el reloj de cada intento (`intentos_evaluacion.orden`, `pregunta_actual`, `pregunta_inicio`: 60 s por pregunta controlados en el servidor), `respuestas.confirmada_en` (una respuesta confirmada ya no cambia) y `acciones_deshacer` (el "Deshacer" de 8 s). También pone 60 s por pregunta en todas las evaluaciones. El 09 pone el nivel real de cada curso según el contenido de sus videos (avanzados: Introducción a la IA, Análisis de datos con Excel y Power BI; intermedios: Fundamentos de redes, Illustrator, DaVinci Resolve y Contabilidad; los otros 23, básicos) y cambia el título del curso 18 a "Power BI y DAX" (inglés "Power BI and DAX"; en quechua igual, porque los nombres propios no se traducen). Solo hace `UPDATE`: no cambia el esquema ni borra datos, y el slug `power-bi-desde-cero` sigue igual.
   Si tu base ya existía y no quieres recrearla, ejecuta solo los que te falten, en orden: `db/03_cursos_quechua.sql`, `db/04_titulos_quechua.sql`, `db/05_cursos_ingles.sql`, `db/06_evaluaciones.sql`, `db/07_evaluaciones_modulo.sql`, `db/08_usabilidad.sql` y luego `db/09_niveles.sql` (en Workbench: File → Open SQL Script → el rayo; o con `mysql -u root -p < db/09_niveles.sql`). El 08 se ejecuta **una sola vez** (agrega columnas); el 09 se puede repetir sin problema.
   También puedes ejecutar un solo script sin borrar la base con `npm run db:setup -- --solo 09_niveles.sql` (no acepta el 00, que borra la base). Al final comprueba los conteos igual que siempre, salvo los usuarios.
4. Pide el `CLAUDE.md` (no está en git) y ponlo en la raíz del proyecto.
5. Cuentas de prueba: `gbarreto@correo.com` / `Aulaviva2026!` (estudiante), `admin@aulaviva.pe` / `Admin2026!` (administrador) y los 1000 estudiantes generados (p. ej. `renzo.rojas@correo.com`) con `Estudiante2026!`.

## Estilos: Tailwind CSS v4 con los tokens

El proyecto usa **Tailwind CSS v4** con su plugin oficial de Vite (`@tailwindcss/vite`, configurado en `astro.config.mjs`). La entrada es `src/styles/global.css` (se importa en `src/layouts/Publico.astro`).

- **Los tokens mandan.** Los colores, tamaños de texto, espacios, radios y sombras están en `src/styles/tokens.css` como variables CSS, una vez por tema (Claro, Oscuro y Daltonismo en `tokens.css`; Alto contraste en `contraste.css`). `src/styles/tema.css` los expone a Tailwind con `@theme inline`, así `bg-paper` significa `background: var(--paper)` y el color cambia solo cuando cambia `<html data-tema>` (menú "Tema", cookie `tema`).
- **Solo existen las utilidades de los tokens:** la paleta y los tamaños por defecto de Tailwind están desactivados (`bg-blue-500` o `text-sm` no generan nada). No uses `dark:` ni colores en hexadecimal en las clases.
- **Ejemplos:** `bg-white text-ink rounded-tarjeta p-e4` (tarjeta), `bg-yellow text-tinta min-h-control rounded-control` (acción principal), `text-h2`, `text-pequeno text-ink2`, `gap-e3` (16 px) o `gap-2` (8 px), `shadow-1`, `max-md:flex-col` (menos de 900 px).
- **Todo con utilidades en el marcado.** Prohibido `<style>` en componentes y páginas y prohibido crear archivos CSS. Lo que cambia JavaScript, los descendientes y los temas van con variantes arbitrarias (`[&.abierto]:`, `[&_.x]:`, `aria-expanded:`, `[:root[data-tema=oscuro]_&]:`). CSS propio solo en `src/styles` y solo cuando Tailwind no puede (tokens, `base.css`, `animaciones.css`, `contraste.css`).
- **Tema Daltonismo** (`<html data-tema="daltonismo">`, misma cookie `tema`; nunca lo elige el sistema, solo la persona desde el menú): paleta **Okabe-Ito** (Okabe, M. e Ito, K., *Color Universal Design: How to make figures and presentations that are friendly to colorblind people*, 2002/2008, https://jfly.uni-koeln.de/color/). Primario y enlaces = azul, éxito = verde azulado, error = bermellón, advertencia = naranja, acción secundaria = celeste (solo de fondo), etiquetas = púrpura rojizo (solo de fondo), acción principal = amarillo. Donde un color no llega a 4,5:1 como texto (o 3:1 como ícono o franja) se baja **solo su luminosidad**; cada ajuste está en el comentario del bloque `:root[data-tema='daltonismo']` de `tokens.css` con su contraste real. Si cambias un color de ese bloque, vuelve a medirlo y vuelve a simularlo (DevTools → Rendering → Emulate vision deficiencies: protanopia, deuteranopia, tritanopia).
- **Nunca solo color (todos los temas):** todo estado lleva ícono **y** texto además del color: insignias de estado (`Badge` pone el ícono solo en los tonos rojo, naranja y verde), avisos `.aviso--error` / `.aviso--advertencia` siempre con `<Icono>`, barras de progreso con el porcentaje escrito, el reloj de la evaluación (a los 10 s cambia a ícono de alerta + «Poco tiempo») y la categoría de cada curso con su nombre visible («Categoría: Negocios») donde aparezca su color (catálogo, «Continúa» del Inicio, Mis cursos, Mis certificados; en el Detalle, en las migas). Es obligatorio porque en Daltonismo el naranja se repite (advertencia y Habilidades).
- **Colores de las categorías:** `--cat-tecnologia`, `--cat-diseno`, `--cat-negocios` y `--cat-habilidades` (en `tokens.css`, con valores para Claro, Oscuro y Daltonismo). Son el fondo de la portada de los cursos y la franja de avance de Mis cursos. El color sale de la categoría, no del curso: el repositorio devuelve `color: "var(--cat-…)"` (`colorDeCategoria` en `lib/repositorio.ts`) y la columna `cursos.color` ya no se muestra.
- Para revisarlo antes de subir: `grep -rln "<style" src` no debe devolver nada.
- Antes de subir: `npm run build` y `npx astro check` sin errores, y revisa la pantalla en los 4 temas (Claro, Oscuro, Alto contraste y Daltonismo).

## Usabilidad: lo que ya hace el sistema (no lo repitas en cada pantalla)

- **Deshacer (8 s):** después de una acción reversible el servidor devuelve un token `deshacer`; en el navegador `ofrecerDeshacer({ texto, token, alDeshacer })` de `src/scripts/deshacer.ts` muestra el aviso con "Deshacer" (`AvisoDeshacer.astro`, ya en `Publico.astro`) y Ctrl+Z hace lo mismo. `POST /api/deshacer` lo revierte en MySQL. Hoy: marcar/desmarcar clase, salir de un curso, desactivar/activar usuario y anular certificado (este además con la confirmación de 3 s).
- **Atajos de teclado** (`src/scripts/atajos.ts`, panel `PanelAtajos.astro` con Ctrl+/): siempre con modificador y nunca dentro de un campo de texto. Un botón que avanza o retrocede lleva `data-atajo="siguiente" | "anterior"` (Ctrl+→ / Ctrl+←), `aria-keyshortcuts` y el atajo en el `title` (`atajos.conAtajo`); si está bloqueado, `data-atajo-bloqueado` con el mensaje que se anuncia. No uses atajos del navegador (Ctrl+S, Ctrl+A…), Alt+flechas, Ctrl+Alt ni Alt con A, B, D, E, F, H, M, S, T, V o Y.
- **Filtro de caracteres:** `data-solo="letras"` (nombres) o `data-solo="numeros"` (con `type="text" inputmode="numeric" pattern="[0-9]*"`) en el `<input>`; `src/scripts/validacion-campos.ts` bloquea lo que no vale al teclear y al pegar y muestra el aviso del `<Campo>`. El servidor revisa lo mismo (`SOLO_LETRAS` en `lib/validacion.ts`, `/^\d+$/` en `validacion-curso.ts`).
- **Migas:** `<Migas items={[{ texto, href }, …, { texto }]} />` (la última es la página actual).
- **Una sola acción amarilla en el catálogo y tarjetas clicables** (`CatalogoCursos.astro`): en `/catalogo` solo va en amarillo el «Ver curso» del mismo curso destacado de la portada (regla de `cursoDestacado`, calculada en `catalogo.ts` sobre la lista completa). Toda la tarjeta lleva al curso con el patrón de enlace extendido: el `::after` del único enlace cubre la tarjeta, sin JavaScript y con una sola parada de Tab. Si haces otra tarjeta clicable, no le pongas `transform` al enlace (lo haría contenedor del `::after`): mueve el crecer / hundirse a la tarjeta con `:has(a:hover)` / `:has(a:active)`.
- **Portadas de los cursos con la miniatura de YouTube** (catálogo, Mis cursos y «Continúa» del Inicio): `<PortadaCurso conMiniatura />` en el `<template>` y, en el script, `ponerMiniatura(portada, curso.miniatura, titulo, lang)` de `src/scripts/util.ts`. `miniatura` es el ID de YouTube del primer video del curso (lo devuelven `/api/cursos`, `/api/mis-cursos` y `/api/inicio`). La imagen es `https://i.ytimg.com/vi/<id>/mqdefault.jpg` (320×180, `loading="lazy"`, `crossorigin="anonymous"`, alt = título del curso). Si falla, si no hay red o si YouTube responde con su imagen gris de "no existe" (120×90), se quita y queda el color de la categoría con su icono. El service worker guarda las vistas en `av-miniaturas-v4` (cache-first, máx. 60). Si algún día se agrega una política de seguridad (CSP), debe permitir `img-src https://i.ytimg.com` y `frame-src https://www.youtube-nocookie.com`.
- **Asistente "Ayuda"** (`Asistente.astro` + `POST /api/asistente`): reglas y datos de la base, sin APIs de pago. Para una pregunta nueva, agrega la intención en `src/pages/api/asistente.ts` y sus textos `asistente.*` en los 3 idiomas. Se oculta durante una evaluación.

## Despliegue: Render (app) + TiDB Cloud (base)

La app es un **Web Service de Node** en Render (región Virginia) y la base es **TiDB Cloud Starter** (compatible con MySQL 8, región AWS us-east-1, **exige TLS**). Las credenciales nunca van en git: en local están en `.env.produccion` (ignorado por `.gitignore`) y en Render, como variables de entorno del servicio.

### 1. Base de datos en TiDB Cloud (una vez, o para reiniciar los datos)

1. En TiDB Cloud crea el cluster Starter en us-east-1 y copia los datos de conexión (Connect → "General").
2. En la raíz del proyecto crea `.env.produccion` con estas variables (los valores reales no se suben):
   ```
   SESSION_SECRET=   DB_HOST=   DB_PORT=   DB_USER=   DB_PASSWORD=   DB_NAME=aulaviva   DB_SSL=true
   ```
3. Crea la base `aulaviva` en TiDB (**la borra si existe**) con los mismos scripts de `db/`:
   ```bash
   npm run db:setup -- --env .env.produccion
   ```
   Debe terminar con "Conteos verificados: 1002 usuarios, 30 cursos, 475 clases, 133 evaluaciones y 459 preguntas."
   Con `DB_SSL=true` la conexión usa TLS 1.2 o superior y verifica el certificado del servidor con los certificados del sistema. Sin `DB_SSL` (MySQL local) se conecta como siempre.
4. **Aplicar un script nuevo sin perder los datos de producción** (cuentas, avance, certificados): no uses `db:setup` completo, porque borra la base. Ejecuta solo ese archivo:
   ```bash
   npm run db:setup -- --env .env.produccion --solo 09_niveles.sql
   ```
   Debe terminar con "Conteos verificados: 30 cursos, 475 clases, 133 evaluaciones, 459 preguntas, 4 cursos intermedios y 3 avanzados." (con `--solo` no cuenta los usuarios, porque en producción puede haber cuentas nuevas). El 09 ya se aplicó así en TiDB el 2026-12-05.

### 2. Web Service en Render

Con el Blueprint: Render → New → Blueprint → este repositorio (lee `render.yaml`). O a mano: New → Web Service, con estos datos:

| Campo | Valor |
| --- | --- |
| Runtime / región | Node · Virginia (US East) |
| Branch | `main` |
| Build Command | `npm ci && npm run build` |
| Start Command | `npm start` (= `node ./dist/server/entry.mjs`) |

Variables de entorno del servicio:

| Variable | Valor |
| --- | --- |
| `NODE_VERSION` | `24` (igual que `engines` de `package.json`) |
| `HOST` | `0.0.0.0` |
| `TZ` | `America/Lima` (saludo, fechas del certificado y registros en hora de Perú) |
| `DB_SSL` | `true` |
| `DB_NAME` | `aulaviva` |
| `SESSION_SECRET` | secreta: cadena aleatoria de 32 bytes o más |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD` | secretas: las de TiDB Cloud |
| `SITE_URL` | opcional: solo con dominio propio (`https://…`) |

`PORT` y `RENDER_EXTERNAL_URL` los pone Render solo: no los agregues.

### 3. Cómo funciona detrás del proxy HTTPS de Render

- `astro.config.mjs` toma la URL pública de `SITE_URL` o, si no está, de `RENDER_EXTERNAL_URL`. Con ella fija `site` y `security.allowedDomains`: Astro confía en `X-Forwarded-Proto`, `X-Forwarded-Host` y `X-Forwarded-For` **solo** para ese dominio. Así `Astro.url` es `https://<dominio>` (origin de la YouTube IFrame API, QR y PDF del certificado), `checkOrigin` acepta los POST de la propia página y el límite de intentos por IP usa la IP real.
- La cookie de sesión es `httpOnly`, `sameSite=lax` y `secure` en producción.
- El manifest de la PWA lleva `id`, `start_url` y `scope` con la URL pública. El service worker solo funciona con HTTPS, y Render lo da.
- Compresión: el servidor de Node (`npm start`) no comprime; el CSS pesa ~206 KB sin comprimir y ~35 KB con gzip. Por eso Lighthouse da 77 en rendimiento contra `npm start` directo y 95–96 con gzip delante. En producción la compresión la pone el proxy de Render; compruébalo con `curl -sI -H "Accept-Encoding: gzip, br" https://<dominio>/ | grep -i content-encoding`.
- Hora: cada conexión hace `SET time_zone` con el desfase de Node (`src/lib/opciones-db.ts`). TiDB está en UTC; con `TZ=America/Lima`, `NOW()` y las fechas que escribe Node quedan en hora de Perú.

### 4. Probar el build de producción contra TiDB en tu PC

```bash
npm run build
# Git Bash:
TZ=America/Lima PORT=8090 node --env-file=.env.produccion ./dist/server/entry.mjs
```
Abre http://localhost:8090. Borra después los datos de prueba que crees, porque es la base de producción.

### Compatibilidad con TiDB (ya aplicada en `db/`)

TiDB no acepta en un mismo `ALTER TABLE`: (1) poner una columna `AFTER` otra que se agrega en ese mismo ALTER; (2) crear un índice o una clave foránea sobre una columna que se agrega en ese mismo ALTER; (3) borrar y volver a crear un índice con el mismo nombre. Por eso los scripts 03, 05, 06, 07 y 08 separan esos ALTER en varios. Los datos y el esquema final son los mismos: se comprobó comparando columnas, índices y claves foráneas de MySQL 8.4 y TiDB. Si escribes un script nuevo, sigue la misma regla.

## CLAUDE.md

`CLAUDE.md` está en `.gitignore`, así que no viaja por git. **Cuando se actualice, se pasa la copia** a quien lo necesite para trabajar con las mismas reglas.
