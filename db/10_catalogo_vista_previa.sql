-- AulaViva · Vista previa de 10_catalogo.sql (SOLO LECTURA: no cambia nada).
USE aulaviva;
-- Muestra qué filas tocaría 10_catalogo.sql. Ejecútala en la consola SQL de TiDB Cloud (o con un cliente MySQL) antes de aplicar.

-- 1. El curso «¿Como mejorar mi comunicacion?» y descripciones «Aprenderas Habilidades…»
SELECT id, titulo, resumen, descripcion FROM cursos
 WHERE (id > 30 AND titulo IN ('¿Como mejorar mi comunicacion?', 'Como mejorar mi comunicacion?', '¿Como mejorar mi comunicacion', 'Como mejorar mi comunicacion'))
    OR descripcion LIKE 'Aprenderas Habilidades%';

-- 2. Textos con alguna palabra sin tilde de la lista
SELECT 'curso' AS tipo, id, titulo, resumen, descripcion FROM cursos
 WHERE REGEXP_LIKE(CONCAT_WS(' ', titulo, resumen, descripcion), '\\b(comunicacion|Comunicacion|informacion|Informacion|programacion|Programacion|introduccion|Introduccion|presentacion|Presentacion|organizacion|Organizacion|educacion|Educacion|gestion|Gestion|sesion|Sesion|version|Version|leccion|Leccion|aplicacion|Aplicacion|funcion|Funcion|evaluacion|Evaluacion|configuracion|Configuracion|instalacion|Instalacion|animacion|Animacion|edicion|Edicion|creacion|Creacion|administracion|Administracion|planificacion|Planificacion|negociacion|Negociacion|motivacion|Motivacion|resolucion|Resolucion|solucion|Solucion|conexion|Conexion|expresion|Expresion|comprension|Comprension|atencion|Atencion|relacion|Relacion|situacion|Situacion|automatizacion|Automatizacion|produccion|Produccion|tecnica|Tecnica|tecnicas|Tecnicas|tecnico|Tecnico|tecnicos|Tecnicos|basico|Basico|basica|Basica|basicos|Basicos|basicas|Basicas|practico|Practico|practicos|Practicos|rapido|Rapido|rapida|Rapida|facil|Facil|faciles|Faciles|dificil|Dificil|util|Util|utiles|Utiles|analisis|Analisis|grafico|Grafico|graficos|Graficos|grafica|Grafica|graficas|Graficas|logica|Logica|metodo|Metodo|metodos|Metodos|codigo|Codigo|codigos|Codigos|pagina|Pagina|paginas|Paginas|numero|Numero|numeros|Numeros|matematicas|Matematicas|estadistica|Estadistica|tambien|Tambien|despues|Despues|ademas|Ademas|aqui|Aqui|asi|Asi|aprenderas|Aprenderas|conoceras|Conoceras|sabras|Sabras|podras|Podras|dominaras|Dominaras|descubriras|Descubriras|crearas|Crearas|mejoraras|Mejoraras|tendras|Tendras|haras|Haras|desarrollaras|Desarrollaras|usaras|Usaras|modulo|Modulo|modulos|Modulos|area|Area|areas|Areas|ultimo|Ultimo|ultima|Ultima|ultimos|Ultimos|unico|Unico|unica|Unica|economia|Economia|tecnologia|Tecnologia|tecnologias|Tecnologias|psicologia|Psicologia|metodologia|Metodologia|metodologias|Metodologias|categoria|Categoria|guia|Guia|guias|Guias|dia|Dia|dias|Dias|diseno|Diseno|disenos|Disenos|espanol|Espanol|ingles|Ingles|exito|Exito|publica|Publica)\\b', 'c')
UNION ALL
SELECT 'modulo', id, titulo, NULL, NULL FROM modulos WHERE curso_id > 30 AND REGEXP_LIKE(titulo, '\\b(comunicacion|Comunicacion|informacion|Informacion|programacion|Programacion|introduccion|Introduccion|presentacion|Presentacion|organizacion|Organizacion|educacion|Educacion|gestion|Gestion|sesion|Sesion|version|Version|leccion|Leccion|aplicacion|Aplicacion|funcion|Funcion|evaluacion|Evaluacion|configuracion|Configuracion|instalacion|Instalacion|animacion|Animacion|edicion|Edicion|creacion|Creacion|administracion|Administracion|planificacion|Planificacion|negociacion|Negociacion|motivacion|Motivacion|resolucion|Resolucion|solucion|Solucion|conexion|Conexion|expresion|Expresion|comprension|Comprension|atencion|Atencion|relacion|Relacion|situacion|Situacion|automatizacion|Automatizacion|produccion|Produccion|tecnica|Tecnica|tecnicas|Tecnicas|tecnico|Tecnico|tecnicos|Tecnicos|basico|Basico|basica|Basica|basicos|Basicos|basicas|Basicas|practico|Practico|practicos|Practicos|rapido|Rapido|rapida|Rapida|facil|Facil|faciles|Faciles|dificil|Dificil|util|Util|utiles|Utiles|analisis|Analisis|grafico|Grafico|graficos|Graficos|grafica|Grafica|graficas|Graficas|logica|Logica|metodo|Metodo|metodos|Metodos|codigo|Codigo|codigos|Codigos|pagina|Pagina|paginas|Paginas|numero|Numero|numeros|Numeros|matematicas|Matematicas|estadistica|Estadistica|tambien|Tambien|despues|Despues|ademas|Ademas|aqui|Aqui|asi|Asi|aprenderas|Aprenderas|conoceras|Conoceras|sabras|Sabras|podras|Podras|dominaras|Dominaras|descubriras|Descubriras|crearas|Crearas|mejoraras|Mejoraras|tendras|Tendras|haras|Haras|desarrollaras|Desarrollaras|usaras|Usaras|modulo|Modulo|modulos|Modulos|area|Area|areas|Areas|ultimo|Ultimo|ultima|Ultima|ultimos|Ultimos|unico|Unico|unica|Unica|economia|Economia|tecnologia|Tecnologia|tecnologias|Tecnologias|psicologia|Psicologia|metodologia|Metodologia|metodologias|Metodologias|categoria|Categoria|guia|Guia|guias|Guias|dia|Dia|dias|Dias|diseno|Diseno|disenos|Disenos|espanol|Espanol|ingles|Ingles|exito|Exito|publica|Publica)\\b', 'c')
UNION ALL
SELECT 'clase', id, titulo, NULL, NULL FROM clases WHERE modulo_id IN (SELECT id FROM modulos WHERE curso_id > 30)
   AND REGEXP_LIKE(titulo, '\\b(comunicacion|Comunicacion|informacion|Informacion|programacion|Programacion|introduccion|Introduccion|presentacion|Presentacion|organizacion|Organizacion|educacion|Educacion|gestion|Gestion|sesion|Sesion|version|Version|leccion|Leccion|aplicacion|Aplicacion|funcion|Funcion|evaluacion|Evaluacion|configuracion|Configuracion|instalacion|Instalacion|animacion|Animacion|edicion|Edicion|creacion|Creacion|administracion|Administracion|planificacion|Planificacion|negociacion|Negociacion|motivacion|Motivacion|resolucion|Resolucion|solucion|Solucion|conexion|Conexion|expresion|Expresion|comprension|Comprension|atencion|Atencion|relacion|Relacion|situacion|Situacion|automatizacion|Automatizacion|produccion|Produccion|tecnica|Tecnica|tecnicas|Tecnicas|tecnico|Tecnico|tecnicos|Tecnicos|basico|Basico|basica|Basica|basicos|Basicos|basicas|Basicas|practico|Practico|practicos|Practicos|rapido|Rapido|rapida|Rapida|facil|Facil|faciles|Faciles|dificil|Dificil|util|Util|utiles|Utiles|analisis|Analisis|grafico|Grafico|graficos|Graficos|grafica|Grafica|graficas|Graficas|logica|Logica|metodo|Metodo|metodos|Metodos|codigo|Codigo|codigos|Codigos|pagina|Pagina|paginas|Paginas|numero|Numero|numeros|Numeros|matematicas|Matematicas|estadistica|Estadistica|tambien|Tambien|despues|Despues|ademas|Ademas|aqui|Aqui|asi|Asi|aprenderas|Aprenderas|conoceras|Conoceras|sabras|Sabras|podras|Podras|dominaras|Dominaras|descubriras|Descubriras|crearas|Crearas|mejoraras|Mejoraras|tendras|Tendras|haras|Haras|desarrollaras|Desarrollaras|usaras|Usaras|modulo|Modulo|modulos|Modulos|area|Area|areas|Areas|ultimo|Ultimo|ultima|Ultima|ultimos|Ultimos|unico|Unico|unica|Unica|economia|Economia|tecnologia|Tecnologia|tecnologias|Tecnologias|psicologia|Psicologia|metodologia|Metodologia|metodologias|Metodologias|categoria|Categoria|guia|Guia|guias|Guias|dia|Dia|dias|Dias|diseno|Diseno|disenos|Disenos|espanol|Espanol|ingles|Ingles|exito|Exito|publica|Publica)\\b', 'c');

-- 3. Textos con mayúsculas internas (palabra común de la lista con mayúscula a media frase)
SELECT 'curso' AS tipo, id, titulo, resumen, descripcion FROM cursos
 WHERE REGEXP_LIKE(CONCAT_WS('. ', titulo, resumen, descripcion), '[^.?!:] (De|Del|La|Las|El|Los|Y|Al|En|Con|Para|Por|Sin|Desde|Hasta|Sobre|Entre|Tu|Tus|Mi|Mis|Su|Sus|Un|Una|Unos|Unas|Que|Como|Mejorar|Aprende|Aprender|Habilidades|Habilidad|Curso|Cursos|Clase|Clases|Principiantes|Herramientas|Conceptos|Ejercicios|Ejemplos|Proyectos|Nivel|Básico|Básicos|Intermedio|Avanzado|Comunicación)\\b', 'c')
UNION ALL
SELECT 'modulo', id, titulo, NULL, NULL FROM modulos WHERE curso_id > 30 AND REGEXP_LIKE(titulo, '[^.?!:] (De|Del|La|Las|El|Los|Y|Al|En|Con|Para|Por|Sin|Desde|Hasta|Sobre|Entre|Tu|Tus|Mi|Mis|Su|Sus|Un|Una|Unos|Unas|Que|Como|Mejorar|Aprende|Aprender|Habilidades|Habilidad|Curso|Cursos|Clase|Clases|Principiantes|Herramientas|Conceptos|Ejercicios|Ejemplos|Proyectos|Nivel|Básico|Básicos|Intermedio|Avanzado|Comunicación)\\b', 'c')
UNION ALL
SELECT 'clase', id, titulo, NULL, NULL FROM clases WHERE modulo_id IN (SELECT id FROM modulos WHERE curso_id > 30)
   AND REGEXP_LIKE(titulo, '[^.?!:] (De|Del|La|Las|El|Los|Y|Al|En|Con|Para|Por|Sin|Desde|Hasta|Sobre|Entre|Tu|Tus|Mi|Mis|Su|Sus|Un|Una|Unos|Unas|Que|Como|Mejorar|Aprende|Aprender|Habilidades|Habilidad|Curso|Cursos|Clase|Clases|Principiantes|Herramientas|Conceptos|Ejercicios|Ejemplos|Proyectos|Nivel|Básico|Básicos|Intermedio|Avanzado|Comunicación)\\b', 'c');

-- 3b. Títulos escritos «Todo Con Mayúscula» (cursos del panel, sus módulos y clases)
SELECT 'curso' AS tipo, id, titulo FROM cursos WHERE id > 30 AND REGEXP_LIKE(titulo, ' [A-ZÁÉÍÓÚÑÜ][a-záéíóúñü]', 'c') AND NOT REGEXP_LIKE(titulo, ' [a-záéíóúñü]{3,}', 'c')
UNION ALL
SELECT 'modulo', id, titulo FROM modulos WHERE curso_id > 30 AND REGEXP_LIKE(titulo, ' [A-ZÁÉÍÓÚÑÜ][a-záéíóúñü]', 'c') AND NOT REGEXP_LIKE(titulo, ' [a-záéíóúñü]{3,}', 'c')
UNION ALL
SELECT 'clase', id, titulo FROM clases WHERE modulo_id IN (SELECT id FROM modulos WHERE curso_id > 30)
   AND REGEXP_LIKE(titulo, ' [A-ZÁÉÍÓÚÑÜ][a-záéíóúñü]', 'c') AND NOT REGEXP_LIKE(titulo, ' [a-záéíóúñü]{3,}', 'c');

-- 4. Horas que cambiarían
SELECT c.id, c.titulo, c.horas AS horas_antes, d.clases, d.minutos, GREATEST(1, ROUND(d.minutos / 60)) AS horas_nuevas
  FROM cursos c
  JOIN (SELECT m.curso_id, COUNT(*) AS clases, SUM(cl.duracion_min) AS minutos
          FROM modulos m JOIN clases cl ON cl.modulo_id = m.id GROUP BY m.curso_id) d ON d.curso_id = c.id
 WHERE c.horas <> GREATEST(1, ROUND(d.minutos / 60));

-- 5. Cursos que se deshabilitarían (con sus inscritos): los de prueba y el 90002 (curso del evaluador)
SELECT c.id, c.titulo, c.estado, (SELECT COUNT(*) FROM inscripciones i WHERE i.curso_id = c.id) AS inscritos
  FROM cursos c
 WHERE c.id > 30 AND c.estado = 'publicado'
   AND (c.id = 90002
        OR REGEXP_LIKE(LOWER(c.titulo), '(^|[^a-z])(prueba|pruebas|test|tests|testing|demo|ejemplo|asdf|qwerty|xxx|borrar)([^a-z]|$)', 'c')
        OR NOT REGEXP_LIKE(c.titulo, '[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]', 'c')
        OR CHAR_LENGTH(TRIM(c.titulo)) < 4
        OR NOT EXISTS (SELECT 1 FROM modulos m JOIN clases cl ON cl.modulo_id = m.id WHERE m.curso_id = c.id));

-- 6. Todos los cursos creados en el panel, para revisar a ojo lo que las reglas no detectan
SELECT c.id, c.titulo, c.estado, c.horas, c.fecha_publicacion,
       (SELECT COUNT(*) FROM modulos m JOIN clases cl ON cl.modulo_id = m.id WHERE m.curso_id = c.id) AS clases
  FROM cursos c WHERE c.id > 30 ORDER BY c.id;
