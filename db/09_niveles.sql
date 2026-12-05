-- AulaViva · 09_niveles.sql
-- Nivel de cada curso según el contenido real de sus videos. Ejecutar después de 08.
-- Solo UPDATE (sin ALTER ni DELETE): se puede aplicar sobre una base con datos (p. ej. TiDB Cloud) sin borrar nada.
--   · avanzado:   3 Introducción a la inteligencia artificial, 16 Análisis de datos con Excel, 18 Power BI y DAX.
--   · intermedio: 2 Fundamentos de redes, 12 Illustrator desde cero, 15 Edición de video con DaVinci Resolve,
--                 22 Contabilidad básica.
--   · los otros 23 cursos siguen en básico.
--   · el curso 18 pasa a llamarse "Power BI y DAX" (en inglés "Power BI and DAX"; en quechua los nombres propios
--     no se traducen). El slug power-bi-desde-cero no cambia: los enlaces y los certificados siguen igual.
USE aulaviva;

UPDATE cursos SET nivel = 'avanzado' WHERE id IN (3, 16, 18);
UPDATE cursos SET nivel = 'intermedio' WHERE id IN (2, 12, 15, 22);

UPDATE cursos SET titulo = 'Power BI y DAX', titulo_en = 'Power BI and DAX', titulo_qu = 'Power BI y DAX' WHERE id = 18;
