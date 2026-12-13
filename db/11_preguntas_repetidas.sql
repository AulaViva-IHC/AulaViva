-- AulaViva · 11_preguntas_repetidas.sql — Ninguna evaluación repite un enunciado.
-- Hallazgo: en la evaluación del módulo 1 de «Diseño con Canva» (evaluación 143) las preguntas 1431 y 1432 decían
-- las dos «¿Qué es Canva?» (07_evaluaciones_modulo.sql), así que un intento mostraba la misma pregunta dos veces.
-- Se revisaron los 133 bancos (30 evaluaciones finales y 103 de módulo): era el único enunciado repetido.
-- Arreglo: la 1432 pasa a ser otra pregunta de la misma clase (1.1 «Qué es Canva y para qué sirve»).
-- Se conservan los ids de la pregunta y de sus opciones (y cuál es la correcta, la A): las respuestas y notas
-- ya guardadas no cambian.
-- Solo UPDATE e idempotente: cada sentencia toca la fila solo si aún tiene el texto viejo. No borra ni crea filas.
-- En producción, SOLO así (nunca el db:setup completo, que borra la base):
--   npm run db:setup -- --env .env.produccion --solo 11_preguntas_repetidas.sql
-- Además, el servidor (preguntasDe en src/lib/repositorio.ts) descarta un enunciado repetido de un mismo banco y
-- Crear/Editar curso no deja guardar dos preguntas iguales en una evaluación.

USE aulaviva;

-- Mismo cuidado que 10_catalogo.sql: 07 y 08 dejan SQL_SAFE_UPDATES = 1 en la misma conexión de db:setup.
SET @aulaviva_safe_updates = @@SESSION.SQL_SAFE_UPDATES;
SET SQL_SAFE_UPDATES = 0;

START TRANSACTION;

UPDATE preguntas
   SET enunciado = '¿Qué se puede crear con Canva?'
 WHERE id = 1432 AND evaluacion_id = 143 AND enunciado = '¿Qué es Canva?';

UPDATE opciones SET texto = 'Presentaciones, infografías y publicaciones para redes sociales'
 WHERE pregunta_id = 1432 AND letra = 'A' AND texto = 'Una herramienta de diseño gráfico en línea';
UPDATE opciones SET texto = 'Solo hojas de cálculo con fórmulas'
 WHERE pregunta_id = 1432 AND letra = 'B' AND texto = 'Un antivirus';
UPDATE opciones SET texto = 'Programas para instalar en la computadora'
 WHERE pregunta_id = 1432 AND letra = 'C' AND texto = 'Una hoja de cálculo';
UPDATE opciones SET texto = 'Solo documentos de texto sin imágenes'
 WHERE pregunta_id = 1432 AND letra = 'D' AND texto = 'Un lenguaje de programación';

COMMIT;

SET SQL_SAFE_UPDATES = @aulaviva_safe_updates;

-- Comprobación (debe salir vacía): enunciados repetidos dentro de una misma evaluación.
--   SELECT e.curso_id, p.evaluacion_id, p.enunciado, COUNT(*) AS veces
--     FROM preguntas p JOIN evaluaciones e ON e.id = p.evaluacion_id
--    GROUP BY e.curso_id, p.evaluacion_id, p.enunciado HAVING COUNT(*) > 1;
