-- AulaViva · 08_usabilidad.sql
-- Heurísticas de Nielsen y evaluaciones por módulo. Ejecutar una sola vez, después de 07.
--   · usuarios.activo: el administrador puede desactivar (y reactivar) una cuenta; inactiva = no entra.
--   · vistas_video: segundos del video de cada clase realmente vistos (YouTube IFrame Player API).
--     "Marcar como completada" exige el 70 % (lo revisa el servidor).
--   · intentos_evaluacion: orden al azar de preguntas y opciones de cada intento, la pregunta actual y
--     cuándo empezó (60 s por pregunta, controlado en el servidor: recargar no reinicia el reloj).
--   · respuestas.confirmada_en: una respuesta confirmada ya no se cambia (no se vuelve atrás).
--   · acciones_deshacer: "Deshacer" de 8 s (marcar/desmarcar clase, salir de un curso, desactivar usuario,
--     anular certificado). Token de un solo uso, guardado como hash, que vence a los pocos segundos.
USE aulaviva;

ALTER TABLE usuarios
  ADD COLUMN activo BOOLEAN NOT NULL DEFAULT TRUE AFTER rol;

CREATE TABLE vistas_video (
  usuario_id      INT UNSIGNED NOT NULL,
  clase_id        INT UNSIGNED NOT NULL,
  duracion_seg    INT UNSIGNED NOT NULL DEFAULT 0,      -- duración del video que informó el reproductor (acotada)
  segmentos       JSON NOT NULL,                        -- [[desde, hasta], …] en segundos, ya unidos y ordenados
  segundos_vistos INT UNSIGNED NOT NULL DEFAULT 0,      -- suma de los segmentos
  creado_en       DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  actualizado_en  DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (usuario_id, clase_id),
  CONSTRAINT fk_vista_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE,
  CONSTRAINT fk_vista_clase   FOREIGN KEY (clase_id)   REFERENCES clases(id)   ON DELETE CASCADE
);

-- TiDB Cloud no deja ubicar una columna AFTER otra que se agrega en el mismo ALTER: van en ALTER separados (mismo orden final).
ALTER TABLE intentos_evaluacion ADD COLUMN orden JSON NULL AFTER numero;                                   -- [{"p": pregunta_id, "o": [opcion_id, …]}, …]
ALTER TABLE intentos_evaluacion ADD COLUMN pregunta_actual TINYINT UNSIGNED NOT NULL DEFAULT 0 AFTER orden; -- índice (0…n) en `orden`; n = terminado
ALTER TABLE intentos_evaluacion ADD COLUMN pregunta_inicio DATETIME(3) NULL AFTER pregunta_actual;          -- cuándo empezó a correr la pregunta actual

ALTER TABLE respuestas
  ADD COLUMN confirmada_en DATETIME(3) NULL AFTER opcion_id;                  -- NULL = borrador (aún se puede cambiar)

CREATE TABLE acciones_deshacer (
  token      CHAR(64) PRIMARY KEY,                       -- SHA-256 del token que recibe el navegador
  usuario_id INT UNSIGNED NOT NULL,                      -- quien hizo la acción (solo esa persona puede deshacerla)
  tipo       VARCHAR(20) NOT NULL,                       -- completar | desmarcar | salir | desactivar | activar | anular
  datos      JSON NOT NULL,                              -- lo necesario para volver atrás
  expira_en  DATETIME(3) NOT NULL,
  CONSTRAINT fk_deshacer_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE,
  INDEX ix_deshacer_expira (expira_en)
);

-- 60 s por pregunta en TODAS las evaluaciones (la final también).
SET SQL_SAFE_UPDATES = 0;
UPDATE evaluaciones SET tiempo_pregunta_seg = 60;
SET SQL_SAFE_UPDATES = 1;
