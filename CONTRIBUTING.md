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
   Ejecuta en orden `db/00_schema.sql`, `db/01_cursos_clases.sql`, `db/02_usuarios_inscripciones.sql`, `db/03_cursos_quechua.sql`, `db/04_titulos_quechua.sql`, `db/05_cursos_ingles.sql`, `db/06_evaluaciones.sql` y `db/07_evaluaciones_modulo.sql` (**borra la base `aulaviva` si ya existe**). El 03 agrega `resumen_qu` y `descripcion_qu` a `cursos`: el resumen y la descripción de los 30 cursos en quechua. El 04 agrega `titulo_qu`: el título de los 30 cursos en quechua (los nombres propios como Python, Figma, Excel o Git quedan igual). El 05 agrega `titulo_en`, `resumen_en` y `descripcion_en`: el título, el resumen y la descripción de los 30 cursos en inglés. El 06 carga la evaluación final de los 30 cursos (5 preguntas con 4 opciones cada una; nota mínima 14/20, 3 intentos) y agrega `preguntas.clase_id`, la clase de la que sale cada pregunta (Resultado la usa para "Repasa la clase X.Y"). El 07 agrega una evaluación por módulo (103, con 3 preguntas cada una y 60 s por pregunta) y cambia el esquema: `evaluaciones.modulo_id` (NULL = evaluación final del curso; con valor = evaluación de ese módulo), `evaluaciones.tiempo_pregunta_seg`, `evaluaciones.curso_id` deja de ser único e `intentos_evaluacion.evaluacion_id` (NOT NULL, único con usuario y número). La aplicación busca la evaluación final con `modulo_id IS NULL`; las de módulo aún no se usan en la interfaz.
   Si tu base ya existía y no quieres recrearla, ejecuta solo los que te falten, en orden: `db/03_cursos_quechua.sql`, `db/04_titulos_quechua.sql`, `db/05_cursos_ingles.sql`, `db/06_evaluaciones.sql` y luego `db/07_evaluaciones_modulo.sql` (en Workbench o con `mysql`).
4. Pide el `CLAUDE.md` (no está en git) y ponlo en la raíz del proyecto.
5. Cuentas de prueba: `gbarreto@correo.com` / `Aulaviva2026!` (estudiante), `admin@aulaviva.pe` / `Admin2026!` (administrador) y los 1000 estudiantes generados (p. ej. `renzo.rojas@correo.com`) con `Estudiante2026!`.

## Estilos: Tailwind CSS v4 con los tokens

El proyecto usa **Tailwind CSS v4** con su plugin oficial de Vite (`@tailwindcss/vite`, configurado en `astro.config.mjs`). La entrada es `src/styles/global.css` (se importa en `src/layouts/Publico.astro`).

- **Los tokens mandan.** Los colores, tamaños de texto, espacios, radios y sombras están en `src/styles/tokens.css` como variables CSS, una vez por tema (Claro, Oscuro en `tokens.css`; Alto contraste en `contraste.css`). `src/styles/tema.css` los expone a Tailwind con `@theme inline`, así `bg-paper` significa `background: var(--paper)` y el color cambia solo cuando cambia `<html data-tema>` (menú "Tema", cookie `tema`).
- **Solo existen las utilidades de los tokens:** la paleta y los tamaños por defecto de Tailwind están desactivados (`bg-blue-500` o `text-sm` no generan nada). No uses `dark:` ni colores en hexadecimal en las clases.
- **Ejemplos:** `bg-white text-ink rounded-tarjeta p-e4` (tarjeta), `bg-yellow text-tinta min-h-control rounded-control` (acción principal), `text-h2`, `text-pequeno text-ink2`, `gap-e3` (16 px) o `gap-2` (8 px), `shadow-1`, `max-md:flex-col` (menos de 900 px).
- **Lo que no es una utilidad suelta** (estados que cambia JavaScript, selectores entre elementos, animaciones, el certificado) va en el `<style>` del componente dentro de `@layer components`, con `@apply` y `@reference '../styles/tema.css';` al inicio del bloque.
- Antes de subir: `npm run build` y `npx astro check` sin errores, y revisa la pantalla en los 3 temas.

## CLAUDE.md

`CLAUDE.md` está en `.gitignore`, así que no viaja por git. **Cuando se actualice, se pasa la copia** a quien lo necesite para trabajar con las mismas reglas.
