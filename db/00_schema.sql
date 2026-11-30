-- AulaViva · 00_schema.sql
-- Crea la base y todas las tablas (CLAUDE.md §9). MySQL 8.
-- Orden de carga: 00_schema.sql → 01_cursos_clases.sql → (siguiente) usuarios → inscripciones y avance → certificados.
-- Nombres en español, minúsculas y snake_case; claves foráneas con ON DELETE explícito.

DROP DATABASE IF EXISTS aulaviva;
CREATE DATABASE aulaviva CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
USE aulaviva;

-- ── Fase 1 · Usuarios y sesiones ──────────────────────────────────
CREATE TABLE usuarios (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nombre        VARCHAR(100) NOT NULL,
  correo        VARCHAR(150) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,              -- scrypt$N$r$p$sal$hash (mismo formato que auth.ts)
  rol           ENUM('estudiante','admin') NOT NULL DEFAULT 'estudiante',
  creado_en     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE sesiones (
  id         CHAR(64) PRIMARY KEY,                  -- hash del token de la cookie, nunca el token
  usuario_id INT UNSIGNED NOT NULL,
  expira_en  DATETIME NOT NULL,
  creado_en  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_sesiones_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE,
  INDEX idx_sesiones_expira (expira_en)
);

CREATE TABLE intentos_login (
  id        INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  correo    VARCHAR(150) NOT NULL,
  ip        VARCHAR(45) NOT NULL,
  exito     BOOLEAN NOT NULL,
  creado_en DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_intentos_correo (correo, creado_en)
);

CREATE TABLE intentos_registro (
  id        INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  ip        VARCHAR(45) NOT NULL,
  creado_en DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_registro_ip (ip, creado_en)
);

-- ── Catálogo ──────────────────────────────────────────────────────
CREATE TABLE categorias (
  id     TINYINT UNSIGNED PRIMARY KEY,
  slug   VARCHAR(40) NOT NULL UNIQUE,               -- tecnologia | diseno | negocios | habilidades-blandas
  nombre VARCHAR(60) NOT NULL
);

CREATE TABLE cursos (
  id                INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  slug              VARCHAR(120) NOT NULL UNIQUE,
  titulo            VARCHAR(150) NOT NULL,
  resumen           VARCHAR(255) NOT NULL,
  descripcion       TEXT NOT NULL,
  categoria_id      TINYINT UNSIGNED NOT NULL,
  nivel             ENUM('basico','intermedio','avanzado') NOT NULL DEFAULT 'basico',
  horas             SMALLINT UNSIGNED NOT NULL,
  precio            DECIMAL(8,2) NOT NULL DEFAULT 0.00,  -- soles; 0 = gratis
  etiqueta          ENUM('destacado','nuevo') NULL,
  color             CHAR(7) NOT NULL,                     -- fondo de la portada (#RRGGBB)
  icono             ENUM('pluma','codigo','grafico','red','chat','chispa') NOT NULL,
  imagen            VARCHAR(255) NULL,
  instructor        VARCHAR(120) NOT NULL,                -- canal de YouTube autor de los videos
  requisitos        VARCHAR(255) NULL,
  fuente_youtube    VARCHAR(64) NULL,                     -- ID de la lista de YouTube de origen
  estado            ENUM('borrador','publicado') NOT NULL DEFAULT 'publicado',
  fecha_publicacion DATE NOT NULL,
  creado_por        INT UNSIGNED NULL,                    -- admin que lo publicó (NULL = carga inicial)
  creado_en         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_cursos_categoria FOREIGN KEY (categoria_id) REFERENCES categorias(id) ON DELETE RESTRICT,
  CONSTRAINT fk_cursos_admin     FOREIGN KEY (creado_por)  REFERENCES usuarios(id)   ON DELETE SET NULL
);

CREATE TABLE modulos (
  id       INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  curso_id INT UNSIGNED NOT NULL,
  numero   TINYINT UNSIGNED NOT NULL,
  titulo   VARCHAR(150) NOT NULL,
  CONSTRAINT fk_modulos_curso FOREIGN KEY (curso_id) REFERENCES cursos(id) ON DELETE CASCADE,
  UNIQUE KEY uq_modulo_numero (curso_id, numero)
);

CREATE TABLE clases (
  id               INT UNSIGNED PRIMARY KEY,           -- id del curso × 100 + posición
  modulo_id        INT UNSIGNED NOT NULL,
  posicion         TINYINT UNSIGNED NOT NULL,          -- orden dentro del curso (1, 2, 3…)
  codigo           VARCHAR(8) NOT NULL,                -- "módulo.posición", p. ej. "2.3"
  titulo           VARCHAR(200) NOT NULL,
  duracion_min     SMALLINT UNSIGNED NOT NULL,
  video_youtube_id CHAR(11) NOT NULL,                  -- se ve con https://www.youtube.com/embed/<id>
  documento        VARCHAR(255) NULL,                  -- material de apoyo opcional
  CONSTRAINT fk_clases_modulo FOREIGN KEY (modulo_id) REFERENCES modulos(id) ON DELETE CASCADE,
  INDEX idx_clases_video (video_youtube_id)
);

-- ── Avance del estudiante ─────────────────────────────────────────
CREATE TABLE inscripciones (
  id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  usuario_id      INT UNSIGNED NOT NULL,
  curso_id        INT UNSIGNED NOT NULL,
  inscrito_en     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ultima_clase_id INT UNSIGNED NULL,
  ultimo_acceso   DATETIME NULL,
  CONSTRAINT fk_insc_usuario FOREIGN KEY (usuario_id)      REFERENCES usuarios(id) ON DELETE CASCADE,
  CONSTRAINT fk_insc_curso   FOREIGN KEY (curso_id)        REFERENCES cursos(id)   ON DELETE CASCADE,
  CONSTRAINT fk_insc_clase   FOREIGN KEY (ultima_clase_id) REFERENCES clases(id)   ON DELETE SET NULL,
  UNIQUE KEY uq_inscripcion (usuario_id, curso_id)
);

CREATE TABLE progreso_clases (
  usuario_id    INT UNSIGNED NOT NULL,
  clase_id      INT UNSIGNED NOT NULL,
  completada_en DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (usuario_id, clase_id),
  CONSTRAINT fk_prog_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE,
  CONSTRAINT fk_prog_clase   FOREIGN KEY (clase_id)   REFERENCES clases(id)   ON DELETE CASCADE
);

-- ── Evaluación final ──────────────────────────────────────────────
CREATE TABLE evaluaciones (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  curso_id    INT UNSIGNED NOT NULL UNIQUE,
  nota_minima TINYINT UNSIGNED NOT NULL DEFAULT 14,    -- sobre 20
  intentos    TINYINT UNSIGNED NOT NULL DEFAULT 3,
  tiempo_min  SMALLINT UNSIGNED NOT NULL DEFAULT 20,
  CONSTRAINT fk_eval_curso FOREIGN KEY (curso_id) REFERENCES cursos(id) ON DELETE CASCADE
);

CREATE TABLE preguntas (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  evaluacion_id INT UNSIGNED NOT NULL,
  numero        TINYINT UNSIGNED NOT NULL,
  enunciado     VARCHAR(500) NOT NULL,
  CONSTRAINT fk_preg_eval FOREIGN KEY (evaluacion_id) REFERENCES evaluaciones(id) ON DELETE CASCADE,
  UNIQUE KEY uq_pregunta_numero (evaluacion_id, numero)
);

CREATE TABLE opciones (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  pregunta_id INT UNSIGNED NOT NULL,
  letra       CHAR(1) NOT NULL,                        -- A, B, C, D
  texto       VARCHAR(300) NOT NULL,
  es_correcta BOOLEAN NOT NULL DEFAULT FALSE,
  CONSTRAINT fk_opc_preg FOREIGN KEY (pregunta_id) REFERENCES preguntas(id) ON DELETE CASCADE,
  UNIQUE KEY uq_opcion_letra (pregunta_id, letra)
);

CREATE TABLE intentos_evaluacion (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  usuario_id  INT UNSIGNED NOT NULL,
  curso_id    INT UNSIGNED NOT NULL,
  numero      TINYINT UNSIGNED NOT NULL,               -- 1, 2 o 3
  iniciado_en DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  enviado_en  DATETIME NULL,
  correctas   TINYINT UNSIGNED NULL,
  nota        DECIMAL(4,1) NULL,                       -- sobre 20
  CONSTRAINT fk_int_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE,
  CONSTRAINT fk_int_curso   FOREIGN KEY (curso_id)   REFERENCES cursos(id)   ON DELETE CASCADE,
  UNIQUE KEY uq_intento (usuario_id, curso_id, numero)
);

CREATE TABLE respuestas (
  intento_id  INT UNSIGNED NOT NULL,
  pregunta_id INT UNSIGNED NOT NULL,
  opcion_id   INT UNSIGNED NULL,                       -- NULL = sin responder (cuenta como incorrecta)
  guardada_en DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (intento_id, pregunta_id),
  CONSTRAINT fk_resp_intento  FOREIGN KEY (intento_id)  REFERENCES intentos_evaluacion(id) ON DELETE CASCADE,
  CONSTRAINT fk_resp_pregunta FOREIGN KEY (pregunta_id) REFERENCES preguntas(id)           ON DELETE CASCADE,
  CONSTRAINT fk_resp_opcion   FOREIGN KEY (opcion_id)   REFERENCES opciones(id)            ON DELETE SET NULL
);

-- ── Certificados ──────────────────────────────────────────────────
CREATE TABLE certificados (
  codigo      CHAR(10) PRIMARY KEY,                    -- sin O, 0, I ni 1
  usuario_id  INT UNSIGNED NOT NULL,
  curso_id    INT UNSIGNED NOT NULL,
  nombre      VARCHAR(100) NOT NULL,                   -- nombre confirmado por el estudiante
  emitido_en  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  estado      ENUM('valido','anulado') NOT NULL DEFAULT 'valido',
  motivo      VARCHAR(255) NULL,
  anulado_por INT UNSIGNED NULL,
  anulado_en  DATETIME NULL,
  CONSTRAINT fk_cert_usuario FOREIGN KEY (usuario_id)  REFERENCES usuarios(id) ON DELETE CASCADE,
  CONSTRAINT fk_cert_curso   FOREIGN KEY (curso_id)    REFERENCES cursos(id)   ON DELETE CASCADE,
  CONSTRAINT fk_cert_admin   FOREIGN KEY (anulado_por) REFERENCES usuarios(id) ON DELETE SET NULL,
  UNIQUE KEY uq_certificado (usuario_id, curso_id)
);
