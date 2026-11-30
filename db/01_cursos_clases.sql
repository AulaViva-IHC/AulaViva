-- AulaViva · 01_cursos_clases.sql
-- 30 cursos, sus módulos y sus clases. Cada clase guarda solo el ID del video de YouTube (11 caracteres);
-- el video se ve embebido con https://www.youtube.com/embed/<video_id> y no se descarga.
-- Id de clase = id del curso × 100 + posición (convención de datos-demo.ts). Ejecutar después de schema.sql.
USE aulaviva;

INSERT INTO categorias (id, slug, nombre) VALUES
  (1, 'tecnologia', 'Tecnología'),
  (2, 'diseno', 'Diseño'),
  (3, 'negocios', 'Negocios'),
  (4, 'habilidades-blandas', 'Habilidades blandas');

-- 1. Python desde cero · 25 clases · fuente: https://www.youtube.com/playlist?list=PLyvsggKtwbLW1j0d5yaCkRF9Axpdlhsxz
INSERT INTO cursos (id, slug, titulo, resumen, descripcion, categoria_id, nivel, horas, precio, etiqueta, color, icono, instructor, fuente_youtube, estado, fecha_publicacion) VALUES
  (1, 'python-desde-cero', 'Python desde cero', 'Aprende a programar en Python paso a paso, con ejercicios.', 'Desde la instalación hasta condicionales y bucles, con ejercicios prácticos en cada tema.', 1, 'basico', 7, 0.00, 'destacado', '#1F4E79', 'codigo', 'La Geekipedia de Ernesto', 'PLyvsggKtwbLW1j0d5yaCkRF9Axpdlhsxz', 'publicado', '2026-11-30');
INSERT INTO modulos (id, curso_id, numero, titulo) VALUES
  (1, 1, 1, 'Primeros pasos con Python'),
  (2, 1, 2, 'Datos y operadores'),
  (3, 1, 3, 'Condicionales'),
  (4, 1, 4, 'Ejercicios y bucles');
INSERT INTO clases (id, modulo_id, posicion, codigo, titulo, duracion_min, video_youtube_id) VALUES
  (101, 1, 1, '1.1', 'Presentación del curso', 2, 'mENHDQ8SLsI'),
  (102, 1, 2, '1.2', 'Introducción e instalación de Python', 14, 'DAdRO6ByBoU'),
  (103, 1, 3, '1.3', 'Ejecución y compilación de un programa con Python', 14, 'UzHFkEdnRuc'),
  (104, 1, 4, '1.4', 'Variables en Python', 16, 'w8VZxo1TlnU'),
  (105, 2, 5, '2.1', 'Manipulación de cadenas de caracteres (Strings)', 29, '1CDE1pdVDGw'),
  (106, 2, 6, '2.2', 'Palabras reservadas en Python', 6, '6yBL1mcd7iY'),
  (107, 2, 7, '2.3', 'Operadores aritméticos en Python', 18, '6sOEpHItJHs'),
  (108, 2, 8, '2.4', 'Comentarios en Python', 8, 'xptKv7yhfSA'),
  (109, 2, 9, '2.5', 'Tipos de datos en Python', 16, 'EaWsOcc7R2M'),
  (110, 2, 10, '2.6', 'Entrada de datos desde el teclado', 19, 'vlka4aIRqUc'),
  (111, 3, 11, '3.1', 'Sentencias condicionales simples en Python (if)', 29, 'Moq9OFxQTc4'),
  (112, 3, 12, '3.2', 'Sentencias condicionales compuestas en Python (if - else)', 32, '43NYFfUM5uU'),
  (113, 3, 13, '3.3', 'Sentencias condicionales múltiples en Python (elif)', 23, '6mBL2p1O3AY'),
  (114, 3, 14, '3.4', 'Sentencias condicionales anidadas en Python', 26, 'yJg0_7r3f-M'),
  (115, 3, 15, '3.5', 'Operadores relacionales en Python', 19, '4vKrYztae2I'),
  (116, 3, 16, '3.6', 'Operadores lógicos en Python', 25, '35kWoAtgzic'),
  (117, 4, 17, '4.1', 'Ejercicio práctico #1', 23, 'r4zmpyPaEzw'),
  (118, 4, 18, '4.2', 'Ejercicio práctico #2 (número par o impar)', 15, 'Z3ZQN4mO7sI'),
  (119, 4, 19, '4.3', 'Ejercicio práctico #3 (el número más grande)', 12, 'QgJkSpwVP5Q'),
  (120, 4, 20, '4.4', 'Operadores de asignación', 20, 'CmuDmU6ncV8'),
  (121, 4, 21, '4.5', 'Ejercicio práctico #4 (Calculadora con una sola variable)', 18, 'KIrcdiQKxYw'),
  (122, 4, 22, '4.6', 'Los parámetros end y sep', 8, 'Kadly5Rr7xU'),
  (123, 4, 23, '4.7', 'Bucle o ciclo while', 16, 'aeXYFaIEELA'),
  (124, 4, 24, '4.8', 'Ejercicio práctico #5 (Sucesión Fibonacci)', 19, 'SlIPMihC6KE'),
  (125, 4, 25, '4.9', 'Las sentencias break y continue con while', 15, 'Jh7xb5d8hvw');

-- 2. Fundamentos de redes · 24 clases · fuente: https://www.youtube.com/playlist?list=PLSvxAUzJ-XSfY0KpwV8SHBlyLVcrZkENc
INSERT INTO cursos (id, slug, titulo, resumen, descripcion, categoria_id, nivel, horas, precio, etiqueta, color, icono, instructor, fuente_youtube, estado, fecha_publicacion) VALUES
  (2, 'fundamentos-de-redes', 'Fundamentos de redes', 'Entiende cómo viaja la información en una red y en internet.', 'IP pública y privada, DNS, puertos, modelo OSI, switches, fibra óptica y VLAN, con ejemplos reales.', 1, 'basico', 7, 0.00, 'destacado', '#0E5A6B', 'red', 'NASeros', 'PLSvxAUzJ-XSfY0KpwV8SHBlyLVcrZkENc', 'publicado', '2026-11-30');
INSERT INTO modulos (id, curso_id, numero, titulo) VALUES
  (5, 2, 1, 'Direcciones IP y DNS'),
  (6, 2, 2, 'Puertos y acceso exterior'),
  (7, 2, 3, 'Cómo funciona una red'),
  (8, 2, 4, 'Fibra óptica y tráfico'),
  (9, 2, 5, 'VLAN');
INSERT INTO clases (id, modulo_id, posicion, codigo, titulo, duracion_min, video_youtube_id) VALUES
  (201, 5, 1, '1.1', 'Presentación del curso', 6, 'um41JAqO42g'),
  (202, 5, 2, '1.2', 'Qué es la IP pública', 17, 'gVUE2IDwWA0'),
  (203, 5, 3, '1.3', 'Qué es la IP privada, NAT y puerta de enlace', 12, 'HeZWcZmrQUY'),
  (204, 5, 4, '1.4', 'Qué es IPv6', 10, 'LQf1azzcG7s'),
  (205, 5, 5, '1.5', 'Qué es y para qué sirve un DNS', 9, '7XjJqUM0dvg'),
  (206, 6, 6, '2.1', 'Qué es un puerto y un socket', 13, '-7DiO35rbN8'),
  (207, 6, 7, '2.2', 'Tipos de puertos: bien conocidos, asignados y efímeros', 20, 'hmGmeGDRUAU'),
  (208, 6, 8, '2.3', 'Acceso exterior, DDNS, DMZ y CG-NAT', 24, '8e2OY6ou3l0'),
  (209, 6, 9, '2.4', 'Conexiones inversas y UPnP', 17, 'tyfAsrS7KIs'),
  (210, 6, 10, '2.5', 'Ejemplos prácticos', 20, 'LWlxZew1U6Q'),
  (211, 6, 11, '2.6', 'Todo lo que necesitas saber sobre CG-NAT', 19, 'Okol1psVOD8'),
  (212, 7, 12, '3.1', 'Modelo de capas OSI y TCP/IP', 25, 'iNh-62Mf0O4'),
  (213, 7, 13, '3.2', 'Cómo funciona una conexión en internet', 29, '4-ai8jlzcVo'),
  (214, 7, 14, '3.3', 'Cómo funciona un switch y por qué debes usarlo', 24, 'w_CArT71qHc'),
  (215, 7, 15, '3.4', 'Cómo mejorar el rendimiento del router', 19, 'M-7HhMS6Hz0'),
  (216, 7, 16, '3.5', 'Seguridad y privacidad DNS', 27, 'ciqkfi95kTg'),
  (217, 8, 17, '4.1', 'Introducción a las redes de fibra óptica', 24, 'CdAl3cECvJI'),
  (218, 8, 18, '4.2', 'Transceptores, conectores y tipos de pulido de fibra', 24, 'a1NnnVORlO0'),
  (219, 8, 19, '4.3', 'Unicast, multicast y broadcast', 12, 'vZWnpnj50K4'),
  (220, 9, 20, '5.1', 'Qué son las VLAN, para qué sirven y cómo funcionan', 26, 'vzY9DJuIe9U'),
  (221, 9, 21, '5.2', 'VLAN para principiantes: Access vs Trunk con ejemplos reales', 16, 'USmPUFzcTlE'),
  (222, 9, 22, '5.3', 'VLAN nativa, de acceso y trunk paso a paso con ejemplos reales', 18, 'RZOqcwLdMqs'),
  (223, 9, 23, '5.4', 'Cómo configurar VLANs en Windows y Mac', 14, 'vXshUKOahIA'),
  (224, 9, 24, '5.5', '¿Tu switch es un cuello de botella? Cómo saberlo y solucionarlo', 18, 'cNfBi9W_Ahc');

-- 3. Introducción a la inteligencia artificial · 20 clases · fuente: https://www.youtube.com/playlist?list=PL-Ogd76BhmcC_E2RjgIIJZd1DQdYHcVf0
INSERT INTO cursos (id, slug, titulo, resumen, descripcion, categoria_id, nivel, horas, precio, etiqueta, color, icono, instructor, fuente_youtube, estado, fecha_publicacion) VALUES
  (3, 'introduccion-a-la-inteligencia-artificial', 'Introducción a la inteligencia artificial', 'Qué es el machine learning y cómo aprenden las redes neuronales.', 'Del aprendizaje supervisado a las redes neuronales, el procesamiento de lenguaje y los modelos de lenguaje (LLM).', 1, 'intermedio', 5, 0.00, 'destacado', '#3B2C85', 'chispa', 'Dot CSV', 'PL-Ogd76BhmcC_E2RjgIIJZd1DQdYHcVf0', 'publicado', '2026-11-30');
INSERT INTO modulos (id, curso_id, numero, titulo) VALUES
  (10, 3, 1, 'Machine learning'),
  (11, 3, 2, 'Redes neuronales'),
  (12, 3, 3, 'Lenguaje y visión'),
  (13, 3, 4, 'Transformers y LLM');
INSERT INTO clases (id, modulo_id, posicion, codigo, titulo, duracion_min, video_youtube_id) VALUES
  (301, 10, 1, '1.1', '¿Qué es el machine learning y el deep learning? Un mapa conceptual', 8, 'KytW151dpqU'),
  (302, 10, 2, '1.2', '¿Qué es el aprendizaje supervisado y no supervisado?', 11, 'oT3arRRB2Cw'),
  (303, 10, 3, '1.3', 'Modelos para entender una realidad caótica', 11, 'Sb8XVheowVQ'),
  (304, 10, 4, '1.4', 'Regresión lineal y mínimos cuadrados ordinarios', 10, 'k964_uNn3l0'),
  (305, 10, 5, '1.5', '¿Qué es el descenso del gradiente?', 10, 'A6FiCDoz8_4'),
  (306, 11, 6, '2.1', '¿Qué es una red neuronal? Parte 1: la neurona', 10, 'MRIv2IwFTPg'),
  (307, 11, 7, '2.2', '¿Qué es una red neuronal? Parte 2: la red', 12, 'uwbHOpp9xkc'),
  (308, 11, 8, '2.3', 'Jugando con redes neuronales (parte 2.5)', 20, 'FVozZVUNOOA'),
  (309, 11, 9, '2.4', '¿Qué es una red neuronal? Parte 3: backpropagation', 12, 'eNIqz_noix8'),
  (310, 11, 10, '2.5', '¿Qué es una red neuronal? Parte 3.5: las matemáticas de backpropagation', 18, 'M5QHwkkHgAA'),
  (311, 11, 11, '2.6', '¿Las redes neuronales aprenden o memorizan? Overfitting y underfitting', 11, '7-6X3DTt3R8'),
  (312, 11, 12, '2.7', 'Cómo identificar el overfitting en tu red neuronal', 13, 'ZmLKqZYlYUI'),
  (313, 11, 13, '2.8', 'Programa una red neuronal con TensorFlow, Keras y Sklearn', 19, 'qTNUbPkR2ao'),
  (314, 12, 14, '3.1', 'Procesamiento de lenguaje natural (NLP): de palabras a vectores', 12, 'Tg1MjMIVArc'),
  (315, 12, 15, '3.2', 'NLP: ¿qué es un embedding?', 16, 'RkYuH_K7Fx4'),
  (316, 12, 16, '3.3', 'Redes neuronales convolucionales: ¿cómo funcionan?', 14, 'V8j1oENVz00'),
  (317, 12, 17, '3.4', 'Patrones dentro de una red neuronal', 15, 'ysqpl6w6Wzg'),
  (318, 13, 18, '4.1', '¿Qué es un transformer? La red neuronal que lo cambió todo', 19, 'aL-EmKuB078'),
  (319, 13, 19, '4.2', 'Transformers (parte 2): ¿por qué son tan potentes?', 16, 'xi94v_jl26U'),
  (320, 13, 20, '4.3', '¿Qué es un LLM? Grandes modelos de lenguaje', 16, 'Sz4qacFBHLk');

-- 4. HTML y CSS desde cero · 24 clases · fuente: https://www.youtube.com/playlist?list=PLPl81lqbj-4LKo66cEts5yC_AjOvqKptm
INSERT INTO cursos (id, slug, titulo, resumen, descripcion, categoria_id, nivel, horas, precio, etiqueta, color, icono, instructor, fuente_youtube, estado, fecha_publicacion) VALUES
  (4, 'html-y-css-desde-cero', 'HTML y CSS desde cero', 'Construye tu primera página web con HTML y CSS.', 'Etiquetas, estilos, colores, márgenes y Flexbox, y al final una página web completa y adaptable.', 1, 'basico', 3, 0.00, NULL, '#B5452A', 'codigo', 'Bluuweb', 'PLPl81lqbj-4LKo66cEts5yC_AjOvqKptm', 'publicado', '2026-11-30');
INSERT INTO modulos (id, curso_id, numero, titulo) VALUES
  (14, 4, 1, 'Fundamentos de HTML'),
  (15, 4, 2, 'Fundamentos de CSS'),
  (16, 4, 3, 'Proyecto web con Flexbox');
INSERT INTO clases (id, modulo_id, posicion, codigo, titulo, duracion_min, video_youtube_id) VALUES
  (401, 14, 1, '1.1', 'HTML y CSS: curso práctico desde cero', 9, 'rr2H086z16s'),
  (402, 14, 2, '1.2', 'HTML5 y Visual Studio Code', 14, 'ni3LEc3kvas'),
  (403, 14, 3, '1.3', 'Introducción a CSS', 5, 'PIKPglimtYk'),
  (404, 14, 4, '1.4', 'HTML: Encabezados o títulos', 8, 'QrJyvzjjDT8'),
  (405, 14, 5, '1.5', 'HTML: Párrafos y formatos', 6, 'rQXF-_UwmGo'),
  (406, 14, 6, '1.6', 'HTML: Atributos', 4, 'z5JkDNG8gtE'),
  (407, 14, 7, '1.7', 'Comentarios en HTML y listas', 5, 'EVAfRe6q-LY'),
  (408, 14, 8, '1.8', 'Semántica o estructura HTML5', 4, 'zpRlWZrLztc'),
  (409, 15, 9, '2.1', 'CSS: Selector, propiedades y valores', 7, 'RErT4Yrx9zw'),
  (410, 15, 10, '2.2', 'CSS: Aplicar estilos', 5, 'X0RNkXYS6Pg'),
  (411, 15, 11, '2.3', 'CSS: Colores', 4, 'ot965xP63eU'),
  (412, 15, 12, '2.4', 'CSS: márgenes y padding', 6, 'oqegxG13FzA'),
  (413, 15, 13, '2.5', 'Introducción a Flexbox', 7, '-N-ch_rmZg0'),
  (414, 15, 14, '2.6', 'CSS: Elementos de bloque y de línea', 3, 'X0qe4XJI5eY'),
  (415, 15, 15, '2.7', 'CSS: Pseudoclases Hover y Active', 5, 'WAAA0fBZy4Y'),
  (416, 15, 16, '2.8', 'Flexbox, parte 1', 11, 'TtgkU8LMGAc'),
  (417, 15, 17, '2.9', 'Flexbox, parte 2', 6, '-yRjE6YieoM'),
  (418, 16, 18, '3.1', 'Proyecto web: maquetación y configuración responsive', 29, '6xfhD0t5IdU'),
  (419, 16, 19, '3.2', 'Proyecto web: Font Awesome y Google Fonts', 7, 'Ti7A1Fq7gew'),
  (420, 16, 20, '3.3', 'Proyecto web: Agregar Imagen de fondo con Css', 5, 'mMMpslBOJKQ'),
  (421, 16, 21, '3.4', 'Proyecto web: Menú con Logo', 12, 'V_6TK57fN90'),
  (422, 16, 22, '3.5', 'Proyecto web: Agregando contenido Html', 6, 'MMGQsrq55rk'),
  (423, 16, 23, '3.6', 'Proyecto web: Agregando los estilos Css finales', 17, 'b0gzbE-2WVg'),
  (424, 16, 24, '3.7', 'Proyecto web: Últimas modificaciones Responsives', 8, 'F8u9WlMltL0');

-- 5. JavaScript para principiantes · 14 clases · fuente: https://www.youtube.com/playlist?list=PLPl81lqbj-4J_AQ3YYnzusbt7FpeL2oea
INSERT INTO cursos (id, slug, titulo, resumen, descripcion, categoria_id, nivel, horas, precio, etiqueta, color, icono, instructor, fuente_youtube, estado, fecha_publicacion) VALUES
  (5, 'javascript-para-principiantes', 'JavaScript para principiantes', 'Da vida a tus páginas web con JavaScript.', 'Funciones, eventos, arreglos, condicionales, bucles y objetos con ejercicios prácticos en el navegador.', 1, 'basico', 2, 0.00, NULL, '#8A6D00', 'codigo', 'Bluuweb', 'PLPl81lqbj-4J_AQ3YYnzusbt7FpeL2oea', 'publicado', '2026-11-30');
INSERT INTO modulos (id, curso_id, numero, titulo) VALUES
  (17, 5, 1, 'Primeros pasos'),
  (18, 5, 2, 'Clases CSS y arreglos'),
  (19, 5, 3, 'Condicionales y bucles'),
  (20, 5, 4, 'Objetos');
INSERT INTO clases (id, modulo_id, posicion, codigo, titulo, duracion_min, video_youtube_id) VALUES
  (501, 17, 1, '1.1', 'Presentación del curso', 3, 'j9oy_rMRfAc'),
  (502, 17, 2, '1.2', 'Cómo agregar JavaScript a una página HTML', 4, 'PY_4QPg2niM'),
  (503, 17, 3, '1.3', 'Ejercicio con innerHTML y onclick', 10, 's7ykocU8Nog'),
  (504, 17, 4, '1.4', 'Cómo crear funciones, primeros pasos', 10, 'CIIAa4Q4CNw'),
  (505, 17, 5, '1.5', 'Ejercicio práctico con Funciones (onclick)', 5, '_ich0REwKHg'),
  (506, 18, 6, '2.1', 'Agregar o quitar clases CSS con classList', 8, 'Aki2eBQyN64'),
  (507, 18, 7, '2.2', 'Cómo crear una barra de progreso con animación', 3, 'dND_2WHWszI'),
  (508, 18, 8, '2.3', 'Cómo crear arreglos (arrays)', 7, '9HmsZxkXeGI'),
  (509, 19, 9, '3.1', 'Condicional if', 11, 'beM9pI3FEQ4'),
  (510, 19, 10, '3.2', 'Bucle for...of (ES6)', 11, '1z-s946FMkY'),
  (511, 19, 11, '3.3', 'Bucle while con ejemplos', 12, 'YNsK84RMzEg'),
  (512, 19, 12, '3.4', 'Práctica: menú de redes sociales', 10, 'fsTK9YJE-Co'),
  (513, 20, 13, '4.1', 'Qué son y cómo hacer Objetos', 9, 'rf3riernYms'),
  (514, 20, 14, '4.2', 'Práctica: creación de objetos y arreglos', 18, 'goCeqBn15Ls');

-- 6. Bases de datos con MySQL · 25 clases · fuente: https://www.youtube.com/playlist?list=PLIf4-vxURWLzDAfmxW9qPa5zYWL1982uo
INSERT INTO cursos (id, slug, titulo, resumen, descripcion, categoria_id, nivel, horas, precio, etiqueta, color, icono, instructor, fuente_youtube, estado, fecha_publicacion) VALUES
  (6, 'bases-de-datos-con-mysql', 'Bases de datos con MySQL', 'Crea bases de datos y consulta información con SQL.', 'Instalación, tablas, inserción de datos, consultas con WHERE, GROUP BY y llaves foráneas.', 1, 'basico', 3, 0.00, NULL, '#00546B', 'grafico', 'FORMAS4P - Formación SAP', 'PLIf4-vxURWLzDAfmxW9qPa5zYWL1982uo', 'publicado', '2026-11-30');
INSERT INTO modulos (id, curso_id, numero, titulo) VALUES
  (21, 6, 1, 'Primeros pasos'),
  (22, 6, 2, 'Tablas y datos'),
  (23, 6, 3, 'Consultas'),
  (24, 6, 4, 'Estructura y funciones avanzadas');
INSERT INTO clases (id, modulo_id, posicion, codigo, titulo, duracion_min, video_youtube_id) VALUES
  (601, 21, 1, '1.1', 'Presentación', 2, 'ocOm_IHPXcU'),
  (602, 21, 2, '1.2', 'Introducción', 9, 'nXy0l2j51yQ'),
  (603, 21, 3, '1.3', 'Instalar MySQL', 9, 'gcDQvoas6Rw'),
  (604, 21, 4, '1.4', 'Crear una base de datos', 11, '1DOd9kkhUjI'),
  (605, 22, 5, '2.1', 'Tipos de datos', 5, 'j_J5SLbHZ6U'),
  (606, 22, 6, '2.2', 'Crear tablas', 10, 'AL-Q8wk5KJw'),
  (607, 22, 7, '2.3', 'Crear tablas (II)', 8, 'KIsSbQ1sFq4'),
  (608, 22, 8, '2.4', 'Insertar datos', 10, 'QUOwD4doB_A'),
  (609, 23, 9, '3.1', 'Operadores relacionales', 6, 'ESmADiAxjpc'),
  (610, 23, 10, '3.2', 'Borrado de registros', 7, 'j-qhhAtu1yE'),
  (611, 23, 11, '3.3', 'WHERE y AND', 6, '3e8t4tkl2Xk'),
  (612, 23, 12, '3.4', 'BETWEEN e IN', 7, 'nGJ3TzJsTZs'),
  (613, 23, 13, '3.5', 'Condición LIKE', 9, '83_VfEJo5kA'),
  (614, 23, 14, '3.6', 'Funciones agregadas', 7, 'QVPJnHEhNvU'),
  (615, 23, 15, '3.7', 'GROUP BY', 8, 'Rt76TcMgJJo'),
  (616, 23, 16, '3.8', 'HAVING', 6, '7wre-TNGR5Q'),
  (617, 23, 17, '3.9', 'ORDER BY', 5, '3-B-RNKmEcE'),
  (618, 24, 18, '4.1', 'Llave foránea', 15, '9V9xvBkVpw8'),
  (619, 24, 19, '4.2', 'Modificaciones (ALTER TABLE)', 14, 'xmVj5wdoU9U'),
  (620, 24, 20, '4.3', 'Autoincremento', 6, 'WduAXs5pEfU'),
  (621, 24, 21, '4.4', 'TRUNCATE', 7, 'FSF-RDvZ2U0'),
  (622, 24, 22, '4.5', 'ZEROFILL', 6, 'dzFdShBORW8'),
  (623, 24, 23, '4.6', 'Expresiones regulares (REGEXP)', 8, 'TkCf8rYGi90'),
  (624, 24, 24, '4.7', 'Columnas calculadas', 7, 'CPpWq4rL_WU'),
  (625, 24, 25, '4.8', 'DISTINCT', 4, 'EoMylc_GJ1Y');

-- 7. Git y GitHub · 9 clases · fuente: https://www.youtube.com/playlist?list=PLh0E4YEf_4oO2WTaoL1MThj5xDSJxDkTO
INSERT INTO cursos (id, slug, titulo, resumen, descripcion, categoria_id, nivel, horas, precio, etiqueta, color, icono, instructor, fuente_youtube, estado, fecha_publicacion) VALUES
  (7, 'git-y-github', 'Git y GitHub', 'Controla las versiones de tu código y publícalo en GitHub.', 'Instalación y configuración de Git, ramas, GitHub Pages y buenas prácticas para tus repositorios.', 1, 'basico', 3, 0.00, NULL, '#24292F', 'codigo', 'Paradigma Indie (Manuel Gil)', 'PLh0E4YEf_4oO2WTaoL1MThj5xDSJxDkTO', 'publicado', '2026-11-30');
INSERT INTO modulos (id, curso_id, numero, titulo) VALUES
  (25, 7, 1, 'Instalación y configuración'),
  (26, 7, 2, 'Trabajar con Git'),
  (27, 7, 3, 'Publicar en GitHub');
INSERT INTO clases (id, modulo_id, posicion, codigo, titulo, duracion_min, video_youtube_id) VALUES
  (701, 25, 1, '1.1', 'Cómo instalar Git en Mac y Linux', 10, 'VY7foMQLsFQ'),
  (702, 25, 2, '1.2', 'Cómo instalar Git en Windows', 4, 'HZ4IjC3H2xw'),
  (703, 25, 3, '1.3', 'Cómo configurar Git', 2, 'ZOsAfmnBq60'),
  (704, 25, 4, '1.4', 'Qué es Markdown', 9, 'fxJk-AN7_-4'),
  (705, 26, 5, '2.1', 'Cómo empezar con Git', 47, '9Gosip42Q0M'),
  (706, 26, 6, '2.2', 'Cómo trabajar con ramas en Git', 36, 'CpbI61mOZ0M'),
  (707, 27, 7, '3.1', 'Cómo publicar en GitHub Pages', 38, 'FKNMsJtIoyk'),
  (708, 27, 8, '3.2', 'Qué debería tener tu repositorio en GitHub', 45, 'x2l6jvBZLCs'),
  (709, 27, 9, '3.3', 'Tips para tus repositorios en Git y GitHub', 9, 'qD3z_kH5AG4');

-- 8. Linux y la terminal · 11 clases · fuente: https://www.youtube.com/playlist?list=PLDbrnXa6SAzU71YLePBL_BDT4Qc5fYtRf
INSERT INTO cursos (id, slug, titulo, resumen, descripcion, categoria_id, nivel, horas, precio, etiqueta, color, icono, instructor, fuente_youtube, estado, fecha_publicacion) VALUES
  (8, 'linux-y-la-terminal', 'Linux y la terminal', 'Domina la línea de comandos de GNU/Linux.', 'Navegar entre directorios, editar archivos, procesos, búsquedas, tuberías y permisos.', 1, 'basico', 2, 0.00, NULL, '#2F3B2F', 'codigo', 'dfbastidas', 'PLDbrnXa6SAzU71YLePBL_BDT4Qc5fYtRf', 'publicado', '2026-11-30');
INSERT INTO modulos (id, curso_id, numero, titulo) VALUES
  (28, 8, 1, 'Archivos y directorios'),
  (29, 8, 2, 'Procesos y búsquedas'),
  (30, 8, 3, 'Permisos y repaso');
INSERT INTO clases (id, modulo_id, posicion, codigo, titulo, duracion_min, video_youtube_id) VALUES
  (801, 28, 1, '1.1', 'Introducción', 4, '3gRhwwkeiog'),
  (802, 28, 2, '1.2', 'Navegando entre directorios', 12, 'JpJm2YUy6_Q'),
  (803, 28, 3, '1.3', 'Modificando el árbol de directorios', 20, 'g8efiDwJ-DU'),
  (804, 28, 4, '1.4', 'Editar y visualizar archivos', 11, 'qtnhWaC7dFM'),
  (805, 28, 5, '1.5', 'Bashrc y bash_profile', 8, 'k6j5TMLm_uo'),
  (806, 29, 6, '2.1', 'Ver y terminar procesos', 5, 'xpzjHyJvQ_I'),
  (807, 29, 7, '2.2', 'Comandos de búsqueda: ls, grep y find', 13, 'JgjCXP7mvd4'),
  (808, 29, 8, '2.3', 'Comandos curl, zip y unzip', 9, 'Nm1Fq0zVCRs'),
  (809, 29, 9, '2.4', 'Tuberías (pipe)', 10, 'Zu2APTyTELc'),
  (810, 30, 10, '3.1', 'Permisos y el comando chmod', 14, 'xGtnKIwAIRA'),
  (811, 30, 11, '3.2', 'Comandos básicos de Linux en Ubuntu', 18, 'RdrPFOO0H84');

-- 9. Diseño de interfaces con Figma · 14 clases · fuente: https://www.youtube.com/playlist?list=PLMln30SKTZi2tDNYrwgV9hRI19V-Ke9yx
INSERT INTO cursos (id, slug, titulo, resumen, descripcion, categoria_id, nivel, horas, precio, etiqueta, color, icono, instructor, fuente_youtube, estado, fecha_publicacion) VALUES
  (9, 'diseno-de-interfaces-con-figma', 'Diseño de interfaces con Figma', 'Diseña pantallas claras y prototipos en Figma.', 'Interfaz, frames, tipografía, grillas, Auto Layout, componentes, variantes y prototipado.', 2, 'basico', 4, 0.00, 'destacado', '#2A2477', 'pluma', 'Espacio UX', 'PLMln30SKTZi2tDNYrwgV9hRI19V-Ke9yx', 'publicado', '2026-11-30');
INSERT INTO modulos (id, curso_id, numero, titulo) VALUES
  (31, 9, 1, 'Primeros pasos en Figma'),
  (32, 9, 2, 'Grillas y efectos'),
  (33, 9, 3, 'Auto Layout y prototipos'),
  (34, 9, 4, 'Componentes y sistemas');
INSERT INTO clases (id, modulo_id, posicion, codigo, titulo, duracion_min, video_youtube_id) VALUES
  (901, 31, 1, '1.1', 'Cómo Crear una Cuenta en Figma y Explorar la Interfaz', 11, 'ExFmmOcBgOQ'),
  (902, 31, 2, '1.2', 'Como crear tu Primer Proyecto en Figma', 9, 'Yj1mupBEZwk'),
  (903, 31, 3, '1.3', 'Frames, propiedades y primeros pasos en Figma', 17, 'ynUOeQnDP1w'),
  (904, 31, 4, '1.4', 'Tipografía y Manejo de Fuentes en Figma', 7, '78xwonbPyic'),
  (905, 32, 5, '2.1', 'Cómo Configurar Grillas y Columnas en Figma', 11, '5bsGVckq2Kw'),
  (906, 32, 6, '2.2', 'Cómo Usar Efectos en Figma: Blur, Drop Shadow y Más', 11, 'RTRfTZfZWEU'),
  (907, 33, 7, '3.1', 'Introducción a Auto Layout en Figma: Teoría y Práctica', 20, '0prdoSKLY-0'),
  (908, 33, 8, '3.2', 'Cómo Usar Auto Layout en un Proyecto Real', 20, 'v3ZPUtBaGCI'),
  (909, 33, 9, '3.3', 'Prototipado y Animaciones en Figma: Introducción Completa', 20, 'UFuEledwjyI'),
  (910, 33, 10, '3.4', 'Auto Layout: Leyenda, Limitaciones y Tips', 19, 'PCKeLbCD15Y'),
  (911, 34, 11, '4.1', 'Introducción a los Componentes en Figma: Propiedades Básicas', 20, 'uVqJqakAwxs'),
  (912, 34, 12, '4.2', 'Cómo Crear Variantes de Componentes en Figma', 18, 'oOtYS0ILvU0'),
  (913, 34, 13, '4.3', 'Grillas y diseño responsivo en Figma', 10, 'AV1KgNBZXjM'),
  (914, 34, 14, '4.4', 'Cómo crear un sistema de color profesional en Figma', 19, 'QDJLbEDjZF8');

-- 10. Fundamentos de diseño gráfico · 8 clases · fuente: https://www.youtube.com/playlist?list=PLQVIjL9XTrQ0uHYoOW09tjDVfbRrdUWfU
INSERT INTO cursos (id, slug, titulo, resumen, descripcion, categoria_id, nivel, horas, precio, etiqueta, color, icono, instructor, fuente_youtube, estado, fecha_publicacion) VALUES
  (10, 'fundamentos-de-diseno-grafico', 'Fundamentos de diseño gráfico', 'Los principios que hacen que un diseño funcione.', 'Elementos básicos, imágenes, composición, identidad de marca, tipografía y teoría del color.', 2, 'basico', 1, 0.00, NULL, '#7A2E5C', 'pluma', 'LearnFree en Español', 'PLQVIjL9XTrQ0uHYoOW09tjDVfbRrdUWfU', 'publicado', '2026-11-30');
INSERT INTO modulos (id, curso_id, numero, titulo) VALUES
  (35, 10, 1, 'Elementos del diseño'),
  (36, 10, 2, 'Tipografía y color');
INSERT INTO clases (id, modulo_id, posicion, codigo, titulo, duracion_min, video_youtube_id) VALUES
  (1001, 35, 1, '1.1', 'Fundamentos del diseño: elementos básicos', 7, '7N2v0bpNFKA'),
  (1002, 35, 2, '1.2', 'Cómo trabajar con imágenes (tipos, usos, formatos)', 7, 'M9-582tZZxU'),
  (1003, 35, 3, '1.3', 'Qué es y cómo usar la disposición y composición', 6, 'gJhOHTOjGO8'),
  (1004, 35, 4, '1.4', 'Qué es la identidad de marca y cuáles son sus componentes', 7, 'tquJKXFPY3M'),
  (1005, 36, 5, '2.1', 'Qué tipos de tipografía existen y cómo usarlas', 6, 'EbV3-AJQElQ'),
  (1006, 36, 6, '2.2', 'Teoría del color', 5, 'cGglJKvpCEs'),
  (1007, 36, 7, '2.3', 'Cómo combinar colores (qué hacer y qué no con el color)', 3, 'gS0EljqGxU0'),
  (1008, 36, 8, '2.4', 'La importancia del diseño', 5, 'aJY0aiYWwLQ');

-- 11. Photoshop desde cero · 12 clases · fuente: https://www.youtube.com/playlist?list=PLuU4dT6jzjW7aWtqsKLW7ptXWuQHdolr7
INSERT INTO cursos (id, slug, titulo, resumen, descripcion, categoria_id, nivel, horas, precio, etiqueta, color, icono, instructor, fuente_youtube, estado, fecha_publicacion) VALUES
  (11, 'photoshop-desde-cero', 'Photoshop desde cero', 'Edita fotos y crea diseños con ejercicios prácticos.', 'Mesa de trabajo, recortes, pluma, diseño para redes sociales, mockups, curvas y retoque.', 2, 'basico', 2, 0.00, NULL, '#0B3D63', 'pluma', 'Nico Iannicelli', 'PLuU4dT6jzjW7aWtqsKLW7ptXWuQHdolr7', 'publicado', '2026-11-30');
INSERT INTO modulos (id, curso_id, numero, titulo) VALUES
  (37, 11, 1, 'Primeros pasos'),
  (38, 11, 2, 'Recortes'),
  (39, 11, 3, 'Diseño y retoque');
INSERT INTO clases (id, modulo_id, posicion, codigo, titulo, duracion_min, video_youtube_id) VALUES
  (1101, 37, 1, '1.1', 'Entender la mesa de trabajo', 11, 'N089RZvDMns'),
  (1102, 37, 2, '1.2', 'Tu primer diseño en Photoshop, paso a paso', 24, 'LRHwvdoZ3Lg'),
  (1103, 38, 3, '2.1', 'Herramientas para recortes simples', 12, 'Hl-eMjzuNgE'),
  (1104, 38, 4, '2.2', 'Extracción de cabello', 8, 'IdX1VrJx0Tc'),
  (1105, 38, 5, '2.3', 'Recortes con la herramienta Pluma', 14, '2z2nO_hKSDQ'),
  (1106, 38, 6, '2.4', 'Diseño de un post para redes sociales', 22, '_N-XD97SCVU'),
  (1107, 38, 7, '2.5', 'Recortar sin destruir tus imágenes', 5, 'kCIh6xodftY'),
  (1108, 39, 8, '3.1', 'Crea tus propios mockups', 8, 'Fi3RjnSCaZU'),
  (1109, 39, 9, '3.2', 'Mejorar el color con curvas', 8, 'ydkVf6DjNU0'),
  (1110, 39, 10, '3.3', '3 herramientas para borrar personas de tus fotos', 12, 'PAGR4Krtx58'),
  (1111, 39, 11, '3.4', 'Cambiar el fondo de una foto', 13, 'LHBht-pQ4QE'),
  (1112, 39, 12, '3.5', 'Edita tus fotos en 5 minutos con la IA de Photoshop', 10, 'OGr6xhKEFQE');

-- 12. Illustrator desde cero · 16 clases · fuente: https://www.youtube.com/playlist?list=PL1LZ9tjvKzYejzln3MbyBLo1JPdXSExAP
INSERT INTO cursos (id, slug, titulo, resumen, descripcion, categoria_id, nivel, horas, precio, etiqueta, color, icono, instructor, fuente_youtube, estado, fecha_publicacion) VALUES
  (12, 'illustrator-desde-cero', 'Illustrator desde cero', 'Crea ilustraciones y logos vectoriales.', 'Pluma, texto, buscatrazos, distorsión, práctica guiada con la pluma y técnicas de ilustración.', 2, 'basico', 5, 0.00, NULL, '#8A4B00', 'pluma', 'Guillot Diseña Tutoriales', 'PL1LZ9tjvKzYejzln3MbyBLo1JPdXSExAP', 'publicado', '2026-11-30');
INSERT INTO modulos (id, curso_id, numero, titulo) VALUES
  (40, 12, 1, 'Herramientas básicas'),
  (41, 12, 2, 'Práctica con la pluma'),
  (42, 12, 3, 'Técnicas de ilustración');
INSERT INTO clases (id, modulo_id, posicion, codigo, titulo, duracion_min, video_youtube_id) VALUES
  (1201, 40, 1, '1.1', 'Iniciando y practicando', 17, 'sekxanyTmGM'),
  (1202, 40, 2, '1.2', 'Herramienta Pluma', 29, 'NtLW7djA15s'),
  (1203, 40, 3, '1.3', 'Herramienta Texto', 28, 'a1yAfoKNXxU'),
  (1204, 40, 4, '1.4', 'Buscatrazos y Creador de formas', 17, '6tZU5ayamcM'),
  (1205, 40, 5, '1.5', 'Distorsión de textos', 13, 'YPsPMqHnUcE'),
  (1206, 41, 6, '2.1', 'Practicando con la pluma, episodio 1', 22, '0Fbg30buAjc'),
  (1207, 41, 7, '2.2', 'Practicando con la pluma, episodio 2', 29, 'DQGoF5MopE4'),
  (1208, 41, 8, '2.3', 'Practicando con la pluma, episodio 3', 29, 'S1PaGVA_jHk'),
  (1209, 41, 9, '2.4', 'Practicando con la pluma, episodio 4', 30, 'CaYHgNxLzr4'),
  (1210, 41, 10, '2.5', 'Practicando con la pluma, episodio 5', 19, 'Z5uV9H9PN9g'),
  (1211, 41, 11, '2.6', 'Practicando con la pluma, episodio 6', 17, 'W05G5oE25W0'),
  (1212, 42, 12, '3.1', 'Cómo agregar texturas a logos', 14, 'dlRcsJyjpTQ'),
  (1213, 42, 13, '3.2', 'Cómo exportar archivos de Illustrator a Photoshop', 9, 'Z0IDw0HpRW0'),
  (1214, 42, 14, '3.3', 'Cómo usar la herramienta Malla', 17, 'aYK5WLI8HrQ'),
  (1215, 42, 15, '3.4', 'Cómo ilustrar cabello (tono sobre tono)', 17, '84TEE8KLdwY'),
  (1216, 42, 16, '3.5', 'Cómo eliminar el fondo de una imagen', 14, 'x0THq_Bpbq8');

-- 13. Diseño con Canva · 9 clases · fuente: https://www.youtube.com/playlist?list=PLQVIjL9XTrQ27pYhpxXLzf5JbAvSqLYER
INSERT INTO cursos (id, slug, titulo, resumen, descripcion, categoria_id, nivel, horas, precio, etiqueta, color, icono, instructor, fuente_youtube, estado, fecha_publicacion) VALUES
  (13, 'diseno-con-canva', 'Diseño con Canva', 'Presentaciones, infografías y publicaciones sin experiencia previa.', 'Crea tu cuenta, diseña presentaciones e infografías y trabaja desde la computadora o el celular.', 2, 'basico', 1, 0.00, NULL, '#00818A', 'pluma', 'LearnFree en Español', 'PLQVIjL9XTrQ27pYhpxXLzf5JbAvSqLYER', 'publicado', '2026-11-30');
INSERT INTO modulos (id, curso_id, numero, titulo) VALUES
  (43, 13, 1, 'Primeros pasos'),
  (44, 13, 2, 'Crear diseños'),
  (45, 13, 3, 'Canva en escritorio y celular');
INSERT INTO clases (id, modulo_id, posicion, codigo, titulo, duracion_min, video_youtube_id) VALUES
  (1301, 43, 1, '1.1', 'Qué es Canva y para qué sirve', 3, '9_CyiVVKwmw'),
  (1302, 43, 2, '1.2', '¿Cómo crear una cuenta en Canva?', 3, 'jnJhBn67Xnc'),
  (1303, 44, 3, '2.1', '¡Crea presentaciones en Canva!', 6, 'gtEG4O577Jw'),
  (1304, 44, 4, '2.2', 'Cómo hacer una infografía en Canva', 6, 'By4xlj-iW_Q'),
  (1305, 44, 5, '2.3', 'Paso a paso para crear diseños en Canva', 6, 'DTCFaVaeSJQ'),
  (1306, 44, 6, '2.4', 'Cómo descargar tus diseños de Canva', 3, 'HZq4UqiexC0'),
  (1307, 45, 7, '3.1', 'Cómo descargar e instalar Canva versión escritorio', 3, 'bFgt1vVdNxo'),
  (1308, 45, 8, '3.2', 'Descarga e instala Canva en tu celular', 3, 'drjXpNvuF10'),
  (1309, 45, 9, '3.3', 'Cómo diseñar en Canva desde tu celular', 4, '4-IeD6qwZ4c');

-- 14. UX desde cero · 11 clases · fuente: https://www.youtube.com/playlist?list=PLMln30SKTZi1vVlKjK-bidBacyN9JTJhJ
INSERT INTO cursos (id, slug, titulo, resumen, descripcion, categoria_id, nivel, horas, precio, etiqueta, color, icono, instructor, fuente_youtube, estado, fecha_publicacion) VALUES
  (14, 'ux-desde-cero', 'UX desde cero', 'Diseña productos pensando en las personas que los usan.', 'Qué es UX y UI, usabilidad, entrevistas con usuarios, wireframes, principios de UI y prototipos.', 2, 'basico', 2, 0.00, NULL, '#4B2C6B', 'pluma', 'Espacio UX', 'PLMln30SKTZi1vVlKjK-bidBacyN9JTJhJ', 'publicado', '2026-11-30');
INSERT INTO modulos (id, curso_id, numero, titulo) VALUES
  (46, 14, 1, 'Qué es UX'),
  (47, 14, 2, 'Investigación con usuarios'),
  (48, 14, 3, 'Wireframes, UI y prototipos');
INSERT INTO clases (id, modulo_id, posicion, codigo, titulo, duracion_min, video_youtube_id) VALUES
  (1401, 46, 1, '1.1', 'Introducción al diseño UX: qué es y para qué sirve', 11, 'Gtjc5wAyY5A'),
  (1402, 46, 2, '1.2', 'Diseño UX vs Diseño UI, ¿Cuál deberías elegir?', 11, 'uGtogZC6PjQ'),
  (1403, 46, 3, '1.3', '¿Vale la pena estudiar diseño UX/UI?', 7, 'v9In68YWgD8'),
  (1404, 46, 4, '1.4', 'Metodologías de Trabajo en el Diseño UX/UI (Ágiles y Tradicionales)', 12, 'YaLml_KB8L4'),
  (1405, 47, 5, '2.1', '¿Qué es la Usabilidad en UX? Secretos para Mejorar la Experiencia de Usuario', 23, 'jJdfAgIJar4'),
  (1406, 47, 6, '2.2', '¿Cómo hacer Entrevistas y Encuestas con Usuarios en UX Design?', 9, 'zqi0hz9YwwM'),
  (1407, 47, 7, '2.3', 'La Guía Definitiva para Identificar y Definir Problemas de UX', 8, 'U8vdzebJoMQ'),
  (1408, 48, 8, '3.1', 'Wireframes en UX: La guía definitiva sobre qué son y cómo crearlos', 13, 'GOBUsO7kV00'),
  (1409, 48, 9, '3.2', 'Principios del Diseño UI: Cómo Crear Webs y Apps que Destaquen', 12, 'VkuKGXeN1GA'),
  (1410, 48, 10, '3.3', 'Guías de diseño UI: 17 elementos de interfaz', 10, 'ozFVv6Ntdlg'),
  (1411, 48, 11, '3.4', 'Cómo crear Prototipos Interactivos en Figma ¿Para qué sirven?', 9, 'VJk7pCL9oYY');

-- 15. Edición de video con DaVinci Resolve · 18 clases · fuente: https://www.youtube.com/playlist?list=PL1EtVnEJg9_NEXTFio-E3rbauQIAJNQyr
INSERT INTO cursos (id, slug, titulo, resumen, descripcion, categoria_id, nivel, horas, precio, etiqueta, color, icono, instructor, fuente_youtube, estado, fecha_publicacion) VALUES
  (15, 'edicion-de-video-con-davinci-resolve', 'Edición de video con DaVinci Resolve', 'Edita tus videos con un programa profesional y gratuito.', 'Línea de tiempo, clips, fotogramas clave, títulos, velocidad, Fusion y corrección de color.', 2, 'basico', 4, 0.00, NULL, '#5A1F1F', 'chispa', 'Mundo Audiovisual', 'PL1EtVnEJg9_NEXTFio-E3rbauQIAJNQyr', 'publicado', '2026-11-30');
INSERT INTO modulos (id, curso_id, numero, titulo) VALUES
  (49, 15, 1, 'Primeros pasos'),
  (50, 15, 2, 'Edición en la línea de tiempo'),
  (51, 15, 3, 'Títulos y velocidad'),
  (52, 15, 4, 'Fusion y color');
INSERT INTO clases (id, modulo_id, posicion, codigo, titulo, duracion_min, video_youtube_id) VALUES
  (1501, 49, 1, '1.1', 'Presentación', 6, 'v0ebzAG9j40'),
  (1502, 49, 2, '1.2', 'Primeros pasos', 12, 'alR9ljtc6-I'),
  (1503, 49, 3, '1.3', 'Importar medios e inicio a la línea de tiempo', 18, 'ppAKFxDpcNs'),
  (1504, 49, 4, '1.4', '¿Qué es el video? FPS y resoluciones', 10, 'BhKgiiFh6kw'),
  (1505, 49, 5, '1.5', 'La línea de tiempo en profundidad', 15, 'ah3w-0vVneo'),
  (1506, 50, 6, '2.1', 'Los clips de video', 12, 'Jxq9pYS2n3w'),
  (1507, 50, 7, '2.2', 'El inspector y el Canvas', 12, 'X5QR2WPPdVI'),
  (1508, 50, 8, '2.3', 'Tu primer ejercicio: trucos y consejos', 13, '7XB2Fi-wWSQ'),
  (1509, 50, 9, '2.4', 'Los fotogramas clave', 12, 'eewmdAjBpiY'),
  (1510, 50, 10, '2.5', 'Los títulos', 15, 'KqgwnboXLes'),
  (1511, 51, 11, '3.1', 'Los generadores', 10, 'ecKaDclMN6s'),
  (1512, 51, 12, '3.2', 'Cámara rápida y cámara lenta', 14, '5JeSJ7A-QHk'),
  (1513, 51, 13, '3.3', 'Las rampas de velocidad', 13, 'dSIl-igBpdQ'),
  (1514, 52, 14, '4.1', 'Introducción a Fusion', 12, 'xFRFvJQk7wA'),
  (1515, 52, 15, '4.2', 'La jerarquía de los nodos', 9, 'M75NEvj6hJc'),
  (1516, 52, 16, '4.3', 'Estados de ánimo con el etalonaje de color', 9, 'vTiepQk4p9Y'),
  (1517, 52, 17, '4.4', 'Introducción a las partículas en Fusion', 12, 'TZdcBSrkFU0'),
  (1518, 52, 18, '4.5', 'El rastreador puntual', 13, 'O0SiokkNLWw');

-- 16. Análisis de datos con Excel · 13 clases · fuente: https://www.youtube.com/playlist?list=PLqOpVv5irrTxAyf0gY88368IYGYGtyESB
INSERT INTO cursos (id, slug, titulo, resumen, descripcion, categoria_id, nivel, horas, precio, etiqueta, color, icono, instructor, fuente_youtube, estado, fecha_publicacion) VALUES
  (16, 'analisis-de-datos-con-excel', 'Análisis de datos con Excel', 'Resume y analiza datos con tablas dinámicas y dashboards.', 'Tablas dinámicas desde cero, agrupar, filtrar, campos calculados y dashboards de ventas e inventarios.', 3, 'intermedio', 3, 0.00, 'destacado', '#1D6B3A', 'grafico', 'Juan David Quintero', 'PLqOpVv5irrTxAyf0gY88368IYGYGtyESB', 'publicado', '2026-11-30');
INSERT INTO modulos (id, curso_id, numero, titulo) VALUES
  (53, 16, 1, 'Tablas dinámicas desde cero'),
  (54, 16, 2, 'Filtros y cálculos'),
  (55, 16, 3, 'Dashboards');
INSERT INTO clases (id, modulo_id, posicion, codigo, titulo, duracion_min, video_youtube_id) VALUES
  (1601, 53, 1, '1.1', '¿Qué son y para qué sirven las tablas dinámicas?', 3, 'b2r7V2iNcIg'),
  (1602, 53, 2, '1.2', 'Cómo hacer tablas dinámicas paso a paso', 11, 'eCfV_R9qW68'),
  (1603, 53, 3, '1.3', 'Agrupar datos en una tabla dinámica', 8, 'E2_PqmoGYPE'),
  (1604, 53, 4, '1.4', 'Rellenar celdas vacías en tablas dinámicas', 4, 'vIm4bp-FoOc'),
  (1605, 54, 5, '2.1', 'Tabla de posiciones y comparativo entre meses', 7, '7db7YHrsiKw'),
  (1606, 54, 6, '2.2', 'Filtrar tablas dinámicas con segmentación', 6, 'bK2-nyo8qZ0'),
  (1607, 54, 7, '2.3', 'Operaciones y cálculos en tablas dinámicas', 7, 'y5HQSO8jzlw'),
  (1608, 54, 8, '2.4', 'Porcentaje de participación en una tabla dinámica', 6, 'CaVAj3OgHYU'),
  (1609, 54, 9, '2.5', 'Campos y elementos calculados', 7, 'O3nR9a-qJ1A'),
  (1610, 54, 10, '2.6', 'Actualizar una tabla dinámica con macros', 5, 'dNF8nen4b-k'),
  (1611, 55, 11, '3.1', 'Dashboard de ventas con gráficos y tablas dinámicas', 48, 'POItom-fXkc'),
  (1612, 55, 12, '3.2', 'Dashboard de inventarios', 62, 'ufRiLdFRicM'),
  (1613, 55, 13, '3.3', '10 consejos y trucos para tablas dinámicas', 17, 'YwkpUj8OSaA');

-- 17. Excel básico · 18 clases · fuente: https://www.youtube.com/playlist?list=PLLniqWgyb4HHfkyWNgMWSvTq6RlUGusgN
INSERT INTO cursos (id, slug, titulo, resumen, descripcion, categoria_id, nivel, horas, precio, etiqueta, color, icono, instructor, fuente_youtube, estado, fecha_publicacion) VALUES
  (17, 'excel-basico', 'Excel básico', 'Fórmulas, gráficos y funciones esenciales de Excel.', 'Fórmulas, gráficos, función SI, BUSCARV, formato condicional, validación y tablas dinámicas.', 3, 'basico', 3, 0.00, NULL, '#217346', 'grafico', 'Dostin Hurtado', 'PLLniqWgyb4HHfkyWNgMWSvTq6RlUGusgN', 'publicado', '2026-11-30');
INSERT INTO modulos (id, curso_id, numero, titulo) VALUES
  (56, 17, 1, 'Primeros pasos'),
  (57, 17, 2, 'Función SI'),
  (58, 17, 3, 'Funciones y formato'),
  (59, 17, 4, 'Datos y seguridad'),
  (60, 17, 5, 'Trucos útiles');
INSERT INTO clases (id, modulo_id, posicion, codigo, titulo, duracion_min, video_youtube_id) VALUES
  (1701, 56, 1, '1.1', 'Introducción para principiantes', 13, 'yKWFMgurUnU'),
  (1702, 56, 2, '1.2', 'Fórmulas y autorrelleno', 17, '47nJsZ97sz0'),
  (1703, 56, 3, '1.3', 'Gráficos', 13, 'BER2KhixV0Y'),
  (1704, 57, 4, '2.1', 'Función SI', 13, 'GafEekpQu1M'),
  (1705, 57, 5, '2.2', 'Función SI anidada', 7, '78kuqNn2fzM'),
  (1706, 57, 6, '2.3', 'Función SI con Y y O', 8, '_Sl2QmSmvuk'),
  (1707, 57, 7, '2.4', 'Función SI con Y y O anidada', 12, 'pu2N8hbY7O4'),
  (1708, 58, 8, '3.1', 'Funciones básicas', 12, 'lWS9fMw1KWQ'),
  (1709, 58, 9, '3.2', 'Función BUSCARV', 15, '09d5OQ9yDXw'),
  (1710, 58, 10, '3.3', 'Formato condicional', 9, '_2Mg5vBSM4U'),
  (1711, 58, 11, '3.4', 'Validación de datos', 14, 'I0kYLaPNgRo'),
  (1712, 59, 12, '4.1', 'Filtros y tablas dinámicas', 16, 'AIipB0FFw7Y'),
  (1713, 59, 13, '4.2', 'Seguridad: libros, hojas y celdas', 12, 'GmjJB8rOGsc'),
  (1714, 59, 14, '4.3', 'Funciones SUMAR.SI y PROMEDIO.SI', 8, 'Wi86aPrar1Y'),
  (1715, 59, 15, '4.4', 'Consolidar datos de varios libros y hojas', 11, 'UPx7DB_F1lo'),
  (1716, 60, 16, '5.1', 'Crear tablas automáticamente', 7, 'AnOzUdlmQa0'),
  (1717, 60, 17, '5.2', 'Filtro avanzado con varios criterios', 6, 'djY65FogQ4U'),
  (1718, 60, 18, '5.3', 'SUMAR.SI y CONTAR.SI con varios criterios', 7, 'saIFcp7HVrA');

-- 18. Power BI desde cero · 12 clases · fuente: https://www.youtube.com/playlist?list=PLXR1MU_rf6FJrCwXm86QOyt_bpghxmtzl
INSERT INTO cursos (id, slug, titulo, resumen, descripcion, categoria_id, nivel, horas, precio, etiqueta, color, icono, instructor, fuente_youtube, estado, fecha_publicacion) VALUES
  (18, 'power-bi-desde-cero', 'Power BI desde cero', 'Convierte datos en reportes interactivos.', 'Primeros pasos, Power Query, modelo en estrella, DAX y dashboards completos.', 3, 'intermedio', 9, 0.00, NULL, '#8A6A00', 'grafico', 'datdata', 'PLXR1MU_rf6FJrCwXm86QOyt_bpghxmtzl', 'publicado', '2026-11-30');
INSERT INTO modulos (id, curso_id, numero, titulo) VALUES
  (61, 18, 1, 'Primeros pasos'),
  (62, 18, 2, 'Preparar y modelar datos'),
  (63, 18, 3, 'DAX'),
  (64, 18, 4, 'Reportes y dashboards');
INSERT INTO clases (id, modulo_id, posicion, codigo, titulo, duracion_min, video_youtube_id) VALUES
  (1801, 61, 1, '1.1', 'Power BI para tu trabajo (Primeros pasos, fácil y rápido)', 28, 'chu6sAn9ESk'),
  (1802, 61, 2, '1.2', 'Cómo usar Power BI (Tutorial desde cero)', 59, 'pwJuFbyhZFE'),
  (1803, 61, 3, '1.3', '¿Quién hace qué en Power BI? Roles y componentes para analisis de datos', 23, 'ivhNiSBu9d0'),
  (1804, 61, 4, '1.4', 'Power BI desde cero: conecta, limpia, visualiza y publica', 45, 'vCdavvzE6eI'),
  (1805, 62, 5, '2.1', 'Power Query desde cero: limpia tus datos paso a paso', 60, 'Qy2nuXXq0II'),
  (1806, 62, 6, '2.2', 'Estructura tus datos correctamente: modelo en estrella Power BI', 22, 'RLIORzfMlOU'),
  (1807, 62, 7, '2.3', 'Power BI tabla de fechas: guía completa desde cero con código DAX listo', 33, 'OBB5XGZprFY'),
  (1808, 63, 8, '3.1', '¿Por qué necesitas DAX en Power BI?', 106, '9DpRSSXjWTA'),
  (1809, 63, 9, '3.2', 'DAX no es complicado: todo se resume a entender el contexto', 29, 'T6dacHMPMtQ'),
  (1810, 64, 10, '4.1', 'Dashboard Power BI desde cero (Reporte completo, sencillo y rápido)', 38, 'gLxp8NRmdZ0'),
  (1811, 64, 11, '4.2', 'Power BI para principiantes: Tu primer reporte dinámico', 58, 'TXZfkgRhy3s'),
  (1812, 64, 12, '4.3', 'Estado de resultados en Power BI', 54, 'nF9LHbFsqb8');

-- 19. Marketing digital · 11 clases · fuente: https://www.youtube.com/playlist?list=PLmYCkf3zdPtE7fKXEhS-9CRlPfpAkj_Ea
INSERT INTO cursos (id, slug, titulo, resumen, descripcion, categoria_id, nivel, horas, precio, etiqueta, color, icono, instructor, fuente_youtube, estado, fecha_publicacion) VALUES
  (19, 'marketing-digital', 'Marketing digital', 'Planifica y lanza tus primeras campañas digitales.', 'Inbound y outbound, planificación de campañas, SEO, Facebook Ads, landing pages y email marketing.', 3, 'basico', 9, 0.00, NULL, '#A23B12', 'chat', 'Seo Andrés Hoyos', 'PLmYCkf3zdPtE7fKXEhS-9CRlPfpAkj_Ea', 'publicado', '2026-11-30');
INSERT INTO modulos (id, curso_id, numero, titulo) VALUES
  (65, 19, 1, 'Fundamentos'),
  (66, 19, 2, 'Campañas y tráfico'),
  (67, 19, 3, 'Publicidad, web y correo');
INSERT INTO clases (id, modulo_id, posicion, codigo, titulo, duracion_min, video_youtube_id) VALUES
  (1901, 65, 1, '1.1', '¿Qué es el Marketing Digital? Inbound y Outbound', 38, 'AEEcwRY8c9I'),
  (1902, 65, 2, '1.2', '¿Cómo planear una campaña de Marketing Digital?', 49, 'hmAvXXSp5oU'),
  (1903, 65, 3, '1.3', 'Mi primera campaña de marketing digital', 48, 'N_6GDfsl4JI'),
  (1904, 66, 4, '2.1', 'Herramientas web gratuitas para marketing digital', 57, 'OfCOqGpR-dM'),
  (1905, 66, 5, '2.2', 'Crear una campaña rápida (repaso)', 74, '8qlB2iAbyKY'),
  (1906, 66, 6, '2.3', '7 estrategias para aumentar el tráfico a tu web', 42, 'M7xKJ8BSn1A'),
  (1907, 66, 7, '2.4', 'Cómo hacer SEO en Google: 7 estrategias', 49, 'r6uLfBnyeT4'),
  (1908, 67, 8, '3.1', 'Planificar tu primera campaña en Facebook Ads (1/2)', 40, 'jdAQlviUKWg'),
  (1909, 67, 9, '3.2', 'Crear una campaña de Facebook Ads en tiempo real (2/2)', 57, 'CEF596h_ZKU'),
  (1910, 67, 10, '3.3', 'Crear una landing page con WordPress', 44, 'ZeDVenTYMlk'),
  (1911, 67, 11, '3.4', 'Tu primera campaña de email marketing con Mailchimp', 52, '2jQzcHD0jJc');

-- 20. Emprendimiento y modelo Canvas · 21 clases · fuente: https://www.youtube.com/playlist?list=PLWA-g4q8kZkU10MCW3PkC2PKoRftxYOM5
INSERT INTO cursos (id, slug, titulo, resumen, descripcion, categoria_id, nivel, horas, precio, etiqueta, color, icono, instructor, fuente_youtube, estado, fecha_publicacion) VALUES
  (20, 'emprendimiento-y-modelo-canvas', 'Emprendimiento y modelo Canvas', 'Diseña y valida tu modelo de negocio con Lean Canvas.', 'Lean Canvas paso a paso, validación de hipótesis, planificación y presentación del proyecto.', 3, 'basico', 3, 0.00, NULL, '#6B3E00', 'chispa', 'PERO PROFE', 'PLWA-g4q8kZkU10MCW3PkC2PKoRftxYOM5', 'publicado', '2026-11-30');
INSERT INTO modulos (id, curso_id, numero, titulo) VALUES
  (68, 20, 1, 'El modelo Lean Canvas'),
  (69, 20, 2, 'Validar las hipótesis'),
  (70, 20, 3, 'Poner en marcha el proyecto');
INSERT INTO clases (id, modulo_id, posicion, codigo, titulo, duracion_min, video_youtube_id) VALUES
  (2001, 68, 1, '1.1', 'El modelo de negocio Lean Canvas', 5, 'H23XhlpZ6xM'),
  (2002, 68, 2, '1.2', 'Mapa de empatía del segmento de clientes', 6, 'RZukugcNAlw'),
  (2003, 68, 3, '1.3', 'Aplicando el modelo de negocios Lean Canvas (parte I)', 6, 'PKMVWKuef50'),
  (2004, 68, 4, '1.4', 'Aplicando el modelo de negocios Lean Canvas (parte II)', 5, 'eceJWJXmHZ8'),
  (2005, 68, 5, '1.5', 'Aplicando el modelo de negocios Lean Canvas (parte III)', 7, '4SSF9K8mqAc'),
  (2006, 68, 6, '1.6', 'Aplicando el modelo de negocios Lean Canvas (parte IV)', 7, 'vKCBEU88qVM'),
  (2007, 68, 7, '1.7', 'Aplicando el modelo de negocios Lean Canvas (parte V)', 9, 'TZJnmUOUAlA'),
  (2008, 68, 8, '1.8', 'Aplicando el modelo de negocios Lean Canvas (parte VI)', 10, 'ANQ1tQlnkZ4'),
  (2009, 68, 9, '1.9', 'Aplicando el modelo de negocios Lean Canvas (parte VII)', 9, 'Z-J6kzxK_7c'),
  (2010, 68, 10, '1.10', 'Aplicando el modelo de negocios Lean Canvas (parte VIII)', 7, '7aGrV8gGvKI'),
  (2011, 68, 11, '1.11', 'Aplicando el modelo de negocios Lean Canvas (parte IX)', 6, 'J9VrP0hjbxU'),
  (2012, 69, 12, '2.1', 'Validación de las hipótesis del segmento de clientes', 14, 'HsSkwNhkS-A'),
  (2013, 69, 13, '2.2', 'Validación de las hipótesis del bloque problemas', 13, 'cowavfw53PM'),
  (2014, 69, 14, '2.3', 'Validación de las hipótesis del bloque solución', 11, '7Th8Y9xnB8A'),
  (2015, 69, 15, '2.4', 'Validación de la propuesta única de valor', 10, 'QW3fh2z9WyM'),
  (2016, 70, 16, '3.1', 'Planificamos nuestro proyecto de emprendimiento', 12, 'dmt0FCcPDWU'),
  (2017, 70, 17, '3.2', 'Empezamos con recursos propios nuestro proyecto de emprendimiento', 10, 'eCSbLoJr-jo'),
  (2018, 70, 18, '3.3', 'Desarrollando relaciones con los clientes en los canales físicos', 10, 'XJcXrWK7hDg'),
  (2019, 70, 19, '3.4', 'Desarrollando relaciones con los clientes en los canales en línea', 12, 'PaNozWBynh4'),
  (2020, 70, 20, '3.5', 'Evaluamos nuestro proyecto de emprendimiento', 8, '3iXYGSAJbyA'),
  (2021, 70, 21, '3.6', 'Presentamos el proyecto a inversionistas y clientes', 15, 'nBfPABGbzzM');

-- 21. Finanzas personales · 7 clases · fuente: https://www.youtube.com/playlist?list=PL4ITFgAw-QGOwVRaUYYqO7rkCQc0D8YdV
INSERT INTO cursos (id, slug, titulo, resumen, descripcion, categoria_id, nivel, horas, precio, etiqueta, color, icono, instructor, fuente_youtube, estado, fecha_publicacion) VALUES
  (21, 'finanzas-personales', 'Finanzas personales', 'Organiza tu dinero, sal de deudas y evita fraudes.', 'Hábitos financieros, presupuesto, tarjetas de crédito, deudas, seguros y prevención de estafas.', 3, 'basico', 1, 0.00, NULL, '#2E5E4E', 'grafico', 'Luis Mi Negocios', 'PL4ITFgAw-QGOwVRaUYYqO7rkCQc0D8YdV', 'publicado', '2026-11-30');
INSERT INTO modulos (id, curso_id, numero, titulo) VALUES
  (71, 21, 1, 'Ordena tu dinero'),
  (72, 21, 2, 'Crédito y protección');
INSERT INTO clases (id, modulo_id, posicion, codigo, titulo, duracion_min, video_youtube_id) VALUES
  (2101, 71, 1, '1.1', 'Rompe con los malos hábitos financieros', 14, '7LAQBeEi_C4'),
  (2102, 71, 2, '1.2', 'Cómo hacer un presupuesto desde cero', 16, 'E0ZZQKa5Y5s'),
  (2103, 71, 3, '1.3', 'Finanzas en pareja', 12, 'oVmK4si8DTQ'),
  (2104, 72, 4, '2.1', 'Cómo funcionan las tarjetas de crédito', 13, 'ib_E4OAWwTE'),
  (2105, 72, 5, '2.2', 'Cómo salir de deudas', 11, 'N7dhovRDHqM'),
  (2106, 72, 6, '2.3', 'Lo que debes saber sobre seguros', 10, 'oy2UZ88wuuw'),
  (2107, 72, 7, '2.4', 'Cómo evitar fraudes y estafas', 12, '4gBUzB-YuVk');

-- 22. Contabilidad básica · 11 clases · fuente: https://www.youtube.com/playlist?list=PLzsP80HPQJ601OBoWZLyuPVDCAdTmJIUG
INSERT INTO cursos (id, slug, titulo, resumen, descripcion, categoria_id, nivel, horas, precio, etiqueta, color, icono, instructor, fuente_youtube, estado, fecha_publicacion) VALUES
  (22, 'contabilidad-basica', 'Contabilidad básica', 'Lee y entiende los estados financieros de un negocio.', 'Cuentas, balance general, estado de resultados, razones financieras, análisis y asientos contables.', 3, 'basico', 4, 0.00, NULL, '#3D3D6B', 'grafico', 'Contador Contado', 'PLzsP80HPQJ601OBoWZLyuPVDCAdTmJIUG', 'publicado', '2026-11-30');
INSERT INTO modulos (id, curso_id, numero, titulo) VALUES
  (73, 22, 1, 'Conceptos básicos'),
  (74, 22, 2, 'Estados financieros'),
  (75, 22, 3, 'Análisis financiero'),
  (76, 22, 4, 'Asientos contables');
INSERT INTO clases (id, modulo_id, posicion, codigo, titulo, duracion_min, video_youtube_id) VALUES
  (2201, 73, 1, '1.1', 'Contabilidad para no contadores', 24, 'gkit5EMqFE4'),
  (2202, 73, 2, '1.2', 'Cuentas de balance y cuentas de resultados', 10, 'ieONSS2bjpI'),
  (2203, 73, 3, '1.3', 'Los 4 estados financieros básicos', 15, 'ld8mBkF7F-Q'),
  (2204, 74, 4, '2.1', 'Balance General paso a paso y fácil', 19, 'iSNMvzR8-8U'),
  (2205, 74, 5, '2.2', 'Estado de resultados paso a paso en Excel para principiantes', 12, 'yKXwLn3LZuM'),
  (2206, 75, 6, '3.1', 'Razones financieras de liquidez', 24, 'sl-UBm6NdXo'),
  (2207, 75, 7, '3.2', 'Razones financieras de apalancamiento', 14, '9GvkvKxyhs8'),
  (2208, 75, 8, '3.3', 'Apalancamiento financiero: qué es y cómo calcularlo', 14, 'm1pV6C6hpMU'),
  (2209, 75, 9, '3.4', 'Análisis horizontal de estados financieros', 14, 'k5Thy3w1aiY'),
  (2210, 75, 10, '3.5', 'Análisis vertical de estados financieros', 14, 'D2Fu0FlmcEI'),
  (2211, 76, 11, '4.1', 'Asientos contables en un programa de contabilidad', 104, '__zMgKQubd0');

-- 23. Scrum y metodologías ágiles · 10 clases · fuente: https://www.youtube.com/playlist?list=PLo24VsoOdC8T5egd5Cn5TaqKVHi0cqrzb
INSERT INTO cursos (id, slug, titulo, resumen, descripcion, categoria_id, nivel, horas, precio, etiqueta, color, icono, instructor, fuente_youtube, estado, fecha_publicacion) VALUES
  (23, 'scrum-y-metodologias-agiles', 'Scrum y metodologías ágiles', 'Organiza proyectos en equipo con Scrum.', 'Agilidad, artefactos, roles, sprint, daily, review, retrospectiva y refinamiento.', 3, 'basico', 3, 0.00, NULL, '#0D5C63', 'chispa', 'Clinica de Agilidad y Coaching', 'PLo24VsoOdC8T5egd5Cn5TaqKVHi0cqrzb', 'publicado', '2026-11-30');
INSERT INTO modulos (id, curso_id, numero, titulo) VALUES
  (77, 23, 1, 'Agilidad y Scrum'),
  (78, 23, 2, 'Eventos de Scrum');
INSERT INTO clases (id, modulo_id, posicion, codigo, titulo, duracion_min, video_youtube_id) VALUES
  (2301, 77, 1, '1.1', '¿Qué es Agilidad?', 34, 'rrA_SqXEcKE'),
  (2302, 77, 2, '1.2', '¿Qué es Scrum?', 25, 'kN-7PFyaiGo'),
  (2303, 77, 3, '1.3', 'Los artefactos de Scrum', 18, 'XL7GKTi2QpI'),
  (2304, 77, 4, '1.4', 'DOR y DOD en Scrum', 12, 'swVQkP-cr_k'),
  (2305, 77, 5, '1.5', 'Los roles en Scrum', 23, 'JjcMXrjiGUg'),
  (2306, 78, 6, '2.1', 'Sprint y Sprint Planning en Scrum', 20, '7XU1ykFx3eg'),
  (2307, 78, 7, '2.2', 'La Daily Meeting en Scrum', 11, 'MgfIo5EBEHQ'),
  (2308, 78, 8, '2.3', 'La sprint review', 8, '7aStrgNbk3Y'),
  (2309, 78, 9, '2.4', 'La Retrospectiva en Scrum', 11, 'D1CJUiYWhqM'),
  (2310, 78, 10, '2.5', 'Refinamiento y cancelación del sprint', 18, 'nR4VaIfS3K8');

-- 24. Comunicación efectiva · 23 clases · fuente: https://www.youtube.com/playlist?list=PLhpP4lFACiPmxD3XcEuF--uxDemMc7uBF
INSERT INTO cursos (id, slug, titulo, resumen, descripcion, categoria_id, nivel, horas, precio, etiqueta, color, icono, instructor, fuente_youtube, estado, fecha_publicacion) VALUES
  (24, 'comunicacion-efectiva', 'Comunicación efectiva', 'Exprésate con claridad y escucha mejor.', 'Elementos y estilos de comunicación, asertividad, barreras, argumentación, escucha activa y lenguaje no verbal.', 4, 'basico', 4, 0.00, 'destacado', '#9C2F5B', 'chat', 'TeoCom', 'PLhpP4lFACiPmxD3XcEuF--uxDemMc7uBF', 'publicado', '2026-11-30');
INSERT INTO modulos (id, curso_id, numero, titulo) VALUES
  (79, 24, 1, 'Bases de la comunicación'),
  (80, 24, 2, 'Comunicación asertiva'),
  (81, 24, 3, 'Hablar y argumentar'),
  (82, 24, 4, 'Escucha y lenguaje no verbal');
INSERT INTO clases (id, modulo_id, posicion, codigo, titulo, duracion_min, video_youtube_id) VALUES
  (2401, 79, 1, '1.1', 'Comunicación asertiva: definición, técnicas y ejemplos', 11, '42lbE_N4-bo'),
  (2402, 79, 2, '1.2', 'La comunicación: definición, elementos y tipos', 10, 'qpNamkCmrik'),
  (2403, 79, 3, '1.3', 'Estilos de comunicación', 13, '9ITxAy7vsBQ'),
  (2404, 79, 4, '1.4', 'Las 5 habilidades de la comunicación efectiva', 11, 'tcBJtYzwiag'),
  (2405, 79, 5, '1.5', 'Habilidades sociales: definición, tipos y ejemplos', 11, 'RRvdJxueiis'),
  (2406, 79, 6, '1.6', 'La intención comunicativa', 10, 'zboDVRlJ23s'),
  (2407, 79, 7, '1.7', 'Barreras de la comunicación', 12, 'j3w3FUloUzs'),
  (2408, 79, 8, '1.8', 'Tipos de comunicación', 11, 'yUGffPwjoqE'),
  (2409, 80, 9, '2.1', 'Técnicas de Comunicación Asertiva', 12, '4k4sOjw5qIg'),
  (2410, 80, 10, '2.2', 'Los 7 pasos de la comunicación asertiva', 8, 'bkViroO43fU'),
  (2411, 80, 11, '2.3', 'Aprende a decir no de manera asertiva', 10, 'czxNJ2zqjPg'),
  (2412, 81, 12, '3.1', '¿Cómo empezar una exposición en el colegio o universidad?', 13, 'HpMzqAj3s3s'),
  (2413, 81, 13, '3.2', 'Cómo elaborar argumentos - Explicación con ejemplos', 10, 'X2TCmnI1DdQ'),
  (2414, 81, 14, '3.3', '5 técnicas para hablar en público sin miedo', 10, 'Mkfnuktu60c'),
  (2415, 81, 15, '3.4', 'Tipos de comunicadores: ¿Cuál eres tú?', 13, 'Ac4UBwTgKvI'),
  (2416, 82, 16, '4.1', '7 errores comunes en una conversación y cómo evitarlos', 10, '4UvrUYNWB_8'),
  (2417, 82, 17, '4.2', 'Escucha activa: Tu guía a la comunicación efectiva', 9, 'pkQyKGgEfGU'),
  (2418, 82, 18, '4.3', 'Hablar versus Comunicar: ¿Cuál es la diferencia?', 10, 'MbbhsS9Wlik'),
  (2419, 82, 19, '4.4', 'Habilidades blandas: definición, tipos y ejemplos', 11, 'Ub0rEzftM1M'),
  (2420, 82, 20, '4.5', 'Comunicación persuasiva: comunica tus ideas', 11, 'mz6rDGCeYAg'),
  (2421, 82, 21, '4.6', 'Lenguaje no verbal: gestos, miradas y apretones', 10, 'ODxY2gP5YLk'),
  (2422, 82, 22, '4.7', 'La fórmula del storytelling efectivo', 13, 'dqPCnzUNLpw'),
  (2423, 82, 23, '4.8', 'Habilidades sociales básicas y avanzadas', 13, 'o8i-vJhtOmQ');

-- 25. Oratoria · 10 clases · fuente: https://www.youtube.com/playlist?list=PL7zGAgpfm2xLPJ3fX4vppoYnDL_JRc6Ko
INSERT INTO cursos (id, slug, titulo, resumen, descripcion, categoria_id, nivel, horas, precio, etiqueta, color, icono, instructor, fuente_youtube, estado, fecha_publicacion) VALUES
  (25, 'oratoria', 'Oratoria', 'Habla en público con seguridad.', 'Estructura del discurso, cómo empezar y terminar, voz, lenguaje corporal y presentaciones.', 4, 'basico', 1, 0.00, NULL, '#7A3B00', 'chat', 'Nacho Tellez', 'PL7zGAgpfm2xLPJ3fX4vppoYnDL_JRc6Ko', 'publicado', '2026-11-30');
INSERT INTO modulos (id, curso_id, numero, titulo) VALUES
  (83, 25, 1, 'El discurso'),
  (84, 25, 2, 'Empezar y terminar'),
  (85, 25, 3, 'Voz, cuerpo y apoyo visual');
INSERT INTO clases (id, modulo_id, posicion, codigo, titulo, duracion_min, video_youtube_id) VALUES
  (2501, 83, 1, '1.1', 'Cómo hacer una gran exposición oral', 6, 'iaJYSIizn94'),
  (2502, 83, 2, '1.2', 'Lo que debes saber para hacer un gran discurso', 3, '78N7tXaOkk4'),
  (2503, 83, 3, '1.3', 'La estructura del discurso persuasivo', 9, '8OOnyNXdBR8'),
  (2504, 84, 4, '2.1', 'Cómo comenzar una exposición', 5, 'wl0RFTyzAzs'),
  (2505, 84, 5, '2.2', 'El error más repetido en las exposiciones', 6, '3sCL5bOfbgs'),
  (2506, 84, 6, '2.3', 'Cómo terminar tu presentación oral', 8, 'V3nLq4Olxhc'),
  (2507, 85, 7, '3.1', 'Cómo usar la voz para hablar en público', 7, 'oN7yueq-3yE'),
  (2508, 85, 8, '3.2', 'El lenguaje corporal', 13, 'Vt6z8GxMvBg'),
  (2509, 85, 9, '3.3', 'Cómo crear una presentación en PowerPoint', 11, 'TTxrUOAJ9n4'),
  (2510, 85, 10, '3.4', 'Cierre del curso', 3, 'jB_BSGhmwuY');

-- 26. Liderazgo · 25 clases · fuente: https://www.youtube.com/playlist?list=PLRt_sFUAViN1gJasTOW9s8B2QGPXcdGwz
INSERT INTO cursos (id, slug, titulo, resumen, descripcion, categoria_id, nivel, horas, precio, etiqueta, color, icono, instructor, fuente_youtube, estado, fecha_publicacion) VALUES
  (26, 'liderazgo', 'Liderazgo', 'Desarrolla las habilidades de un buen líder.', 'Teorías y estilos de liderazgo, atributos de un líder, toma de decisiones y gestión de equipos.', 4, 'basico', 3, 0.00, NULL, '#3E4A89', 'chispa', 'Edutin Academy', 'PLRt_sFUAViN1gJasTOW9s8B2QGPXcdGwz', 'publicado', '2026-11-30');
INSERT INTO modulos (id, curso_id, numero, titulo) VALUES
  (86, 26, 1, 'Qué es el liderazgo'),
  (87, 26, 2, 'Atributos del líder'),
  (88, 26, 3, 'Toma de decisiones'),
  (89, 26, 4, 'Liderazgo en la práctica');
INSERT INTO clases (id, modulo_id, posicion, codigo, titulo, duracion_min, video_youtube_id) VALUES
  (2601, 86, 1, '1.1', 'Presentación del curso', 2, 'UdlM0YT_NwY'),
  (2602, 86, 2, '1.2', 'Qué es el liderazgo', 10, 'f3vL9caxsd4'),
  (2603, 86, 3, '1.3', 'Teorías del liderazgo', 8, 'JMoLDlPQihg'),
  (2604, 86, 4, '1.4', 'Estilos de liderazgo', 6, 'JS3g7yCeYa4'),
  (2605, 86, 5, '1.5', 'Liderazgo ético y responsabilidad social', 8, 'w72U98xCZi4'),
  (2606, 86, 6, '1.6', 'Liderazgo y cultura organizacional', 8, 'fqZ01EKzmMo'),
  (2607, 86, 7, '1.7', 'La importancia de la misión y visión en el liderazgo', 8, 'qsdh41OuzbA'),
  (2608, 87, 8, '2.1', 'Introducción a los atributos del liderazgo', 3, 'aJm_oQUAo4I'),
  (2609, 87, 9, '2.2', 'Características de un buen líder', 12, 'fcfZlCzha6U'),
  (2610, 87, 10, '2.3', 'Comunicación efectiva y liderazgo', 6, 'SoOptVX-lrc'),
  (2611, 87, 11, '2.4', 'Liderazgo organizacional y comunitario', 10, 'mocbMC5Ve1M'),
  (2612, 87, 12, '2.5', 'Estrategias para ser un buen líder', 8, '6c8nmeOAcQI'),
  (2613, 87, 13, '2.6', 'Habilidades de un líder', 11, '176Xe6W61uA'),
  (2614, 88, 14, '3.1', 'Introducción a los análisis del liderazgo', 3, 'N7RX7feyLXA'),
  (2615, 88, 15, '3.2', 'Liderazgo y trabajo en equipo', 11, 'fGO4RpIpW5Y'),
  (2616, 88, 16, '3.3', 'Proceso de toma de decisiones', 8, '3azgOywazTY'),
  (2617, 88, 17, '3.4', 'Estrategias para la toma de decisiones', 10, 'x-47-oJfkjw'),
  (2618, 88, 18, '3.5', 'Evaluación del impacto en la toma de decisiones', 10, 'rdORoWrC_h8'),
  (2619, 88, 19, '3.6', 'El líder y la toma de decisiones', 8, 'xvkR3oypL6Q'),
  (2620, 89, 20, '4.1', 'Introducción a la aplicación del liderazgo', 3, 'xr8YjrKJFJM'),
  (2621, 89, 21, '4.2', 'Importancia de la mejora continua en liderazgo', 10, 'hrouxG-anL4'),
  (2622, 89, 22, '4.3', 'Liderazgo y gestión de equipos', 9, 'jaY0CfmQPZU'),
  (2623, 89, 23, '4.4', 'Técnicas de resolución de conflictos', 12, 'mZFPJQA08OQ'),
  (2624, 89, 24, '4.5', 'Cultura organizacional y liderazgo de Google', 7, 'UjQqfP_jLF8'),
  (2625, 89, 25, '4.6', 'Conclusión del curso', 3, '9Gj6RoaJEys');

-- 27. Trabajo en equipo · 10 clases · fuente: https://www.youtube.com/playlist?list=PL6O_gw90aJTCl3NVEOeY5uTzNK_6S02qX
INSERT INTO cursos (id, slug, titulo, resumen, descripcion, categoria_id, nivel, horas, precio, etiqueta, color, icono, instructor, fuente_youtube, estado, fecha_publicacion) VALUES
  (27, 'trabajo-en-equipo', 'Trabajo en equipo', 'Forma y acompaña equipos de alto desempeño.', 'Grupos y equipos, etapas, equipos de alto desempeño, confianza, pensamiento grupal y coaching de equipos.', 4, 'basico', 2, 0.00, NULL, '#1F6B5A', 'chat', 'ffbonta', 'PL6O_gw90aJTCl3NVEOeY5uTzNK_6S02qX', 'publicado', '2026-11-30');
INSERT INTO modulos (id, curso_id, numero, titulo) VALUES
  (90, 27, 1, 'Grupos y equipos'),
  (91, 27, 2, 'Equipos de alto desempeño'),
  (92, 27, 3, 'Coaching con equipos');
INSERT INTO clases (id, modulo_id, posicion, codigo, titulo, duracion_min, video_youtube_id) VALUES
  (2701, 90, 1, '1.1', '¿Qué es el coaching? Introducción al curso', 3, 's1_j4FfsJEY'),
  (2702, 90, 2, '1.2', 'Gestión de equipos: grupos, equipos y etapas', 16, 'HLTiYQxUQt8'),
  (2703, 90, 3, '1.3', 'Etapas y tipos de equipos de trabajo', 12, 'kYz_xRk0SqM'),
  (2704, 91, 4, '2.1', 'Competencias de un equipo de alto desempeño', 12, 'lD6ijDtOxwE'),
  (2705, 91, 5, '2.2', 'Cómo desarrollar equipos de alto desempeño', 8, 'WDEhudcZOgQ'),
  (2706, 91, 6, '2.3', 'Crear un clima de confianza y valorar la diversidad', 12, 'PvnRA7U6mCc'),
  (2707, 91, 7, '2.4', 'El fenómeno del pensamiento grupal (groupthink)', 9, 'cVXFbniAk2I'),
  (2708, 92, 8, '3.1', 'El gerente como coach del equipo', 14, '0i01_8wltTg'),
  (2709, 92, 9, '3.2', 'Establecer un proceso de coaching', 15, 'u3hlWOpufaA'),
  (2710, 92, 10, '3.3', 'Maestría y dominio personal', 13, 'idAadxvuLCU');

-- 28. Gestión del tiempo · 14 clases · fuente: https://www.youtube.com/playlist?list=PLRt_sFUAViN3waj6rEoXTmaWQ_AGlHJ0l
INSERT INTO cursos (id, slug, titulo, resumen, descripcion, categoria_id, nivel, horas, precio, etiqueta, color, icono, instructor, fuente_youtube, estado, fecha_publicacion) VALUES
  (28, 'gestion-del-tiempo', 'Gestión del tiempo', 'Prioriza, concéntrate y rinde más.', 'Matriz de Eisenhower, objetivos SMART, listas de tareas, distracciones y equilibrio personal.', 4, 'basico', 2, 0.00, NULL, '#5B4B00', 'chispa', 'Edutin Academy', 'PLRt_sFUAViN3waj6rEoXTmaWQ_AGlHJ0l', 'publicado', '2026-11-30');
INSERT INTO modulos (id, curso_id, numero, titulo) VALUES
  (93, 28, 1, 'Por qué gestionar el tiempo'),
  (94, 28, 2, 'Técnicas y herramientas'),
  (95, 28, 3, 'Priorizar y planificar'),
  (96, 28, 4, 'Concentración y equilibrio');
INSERT INTO clases (id, modulo_id, posicion, codigo, titulo, duracion_min, video_youtube_id) VALUES
  (2801, 93, 1, '1.1', 'Presentación del curso', 6, 'MNSnDLO7ct8'),
  (2802, 93, 2, '1.2', 'Importancia de la gestión del tiempo', 9, 'w_Ap01bUhwE'),
  (2803, 93, 3, '1.3', 'Beneficios de la gestión del tiempo', 10, '3A9eUWKrRUI'),
  (2804, 94, 4, '2.1', 'Técnicas de gestión del tiempo', 12, 'Wvt_JorM5yE'),
  (2805, 94, 5, '2.2', 'Matriz de Eisenhower', 12, 'o3B88DHUJrc'),
  (2806, 94, 6, '2.3', 'Herramientas y técnicas de gestión del tiempo', 3, 'qB59qfbe-s4'),
  (2807, 94, 7, '2.4', 'Herramientas digitales para la gestión del tiempo', 7, 'a4SxASJn1uk'),
  (2808, 95, 8, '3.1', 'Cómo priorizar tareas', 7, 'EdlhieTsYVo'),
  (2809, 95, 9, '3.2', 'Qué son y cómo utilizar los objetivos SMART', 6, 'EhKC9dQYiro'),
  (2810, 95, 10, '3.3', 'Cómo hacer una lista de tareas', 12, 'aLrQT8R_jgs'),
  (2811, 96, 11, '4.1', 'Manejo de interrupciones y distracciones', 3, '81rcECBPc3M'),
  (2812, 96, 12, '4.2', 'Interrupciones y distracciones en el trabajo', 11, 'fWdgYKdinvQ'),
  (2813, 96, 13, '4.3', 'Técnicas para mejorar la concentración', 8, 'nk5Xr5G9hdw'),
  (2814, 96, 14, '4.4', 'Cómo equilibrar la vida personal y laboral', 10, 'Ab-IQf86k8c');

-- 29. Inteligencia emocional · 25 clases · fuente: https://www.youtube.com/playlist?list=PLRt_sFUAViN3paiTRnzKq5Jpg0Aiw3rD4
INSERT INTO cursos (id, slug, titulo, resumen, descripcion, categoria_id, nivel, horas, precio, etiqueta, color, icono, instructor, fuente_youtube, estado, fecha_publicacion) VALUES
  (29, 'inteligencia-emocional', 'Inteligencia emocional', 'Reconoce y gestiona tus emociones.', 'Modelos de inteligencia emocional, autoconciencia, estrés, resiliencia, empatía y resolución de conflictos.', 4, 'basico', 5, 0.00, NULL, '#6B2E6B', 'chat', 'Edutin Academy', 'PLRt_sFUAViN3paiTRnzKq5Jpg0Aiw3rD4', 'publicado', '2026-11-30');
INSERT INTO modulos (id, curso_id, numero, titulo) VALUES
  (97, 29, 1, 'Qué es la inteligencia emocional'),
  (98, 29, 2, 'Autoconciencia y estrés'),
  (99, 29, 3, 'Plan de desarrollo personal'),
  (100, 29, 4, 'Empatía y conflictos');
INSERT INTO clases (id, modulo_id, posicion, codigo, titulo, duracion_min, video_youtube_id) VALUES
  (2901, 97, 1, '1.1', 'Presentación del curso', 4, 'vj8ktEAToDw'),
  (2902, 97, 2, '1.2', 'Qué es la inteligencia emocional', 12, '8vwtnlrJgSo'),
  (2903, 97, 3, '1.3', 'Historia de la inteligencia emocional', 8, 'jpcpVWZ8opY'),
  (2904, 97, 4, '1.4', 'Teoría de las inteligencias múltiples de Howard Gardner', 13, 'f8qcJ14Ycvs'),
  (2905, 97, 5, '1.5', 'Peter Salovey y John D. Mayer: Inteligencia emocional', 9, 'Q7KVl_gWxo0'),
  (2906, 97, 6, '1.6', 'Dimensiones del modelo de inteligencia emocional Bar-On', 7, 'Hx-I3HTCSyI'),
  (2907, 97, 7, '1.7', 'Modelo de rasgos de Petrides y Furnham', 8, '24r9vizoN2Y'),
  (2908, 97, 8, '1.8', 'Métodos de evaluación de la inteligencia emocional', 20, 'UM3RL0D7KRw'),
  (2909, 97, 9, '1.9', 'Modelo de inteligencia emocional de Daniel Goleman', 10, 'LIxoEy_VUx0'),
  (2910, 98, 10, '2.1', 'Autoconciencia emocional', 12, 'SZII6CIjlFI'),
  (2911, 98, 11, '2.2', 'Autorregulación emocional', 13, 'Uva-tSlDCGE'),
  (2912, 98, 12, '2.3', 'Cómo manejar el estrés y las emociones', 12, '5oVU_hyfx8k'),
  (2913, 98, 13, '2.4', 'Estrategias para el manejo del estrés', 12, '9dFg5pZKZaE'),
  (2914, 98, 14, '2.5', 'Resiliencia emocional', 13, 'aai-5Xq5w20'),
  (2915, 99, 15, '3.1', 'Plan de desarrollo personal de resiliencia', 27, 'FVhf-sEHDNk'),
  (2916, 99, 16, '3.2', 'Plan de desarrollo personal en inteligencia emocional', 17, 'MAU9wYITcys'),
  (2917, 99, 17, '3.3', 'Desafíos del plan de desarrollo personal', 13, 'k5_P1Bj0bmE'),
  (2918, 100, 18, '4.1', 'Qué es la empatía', 10, 'HzPKrQenMow'),
  (2919, 100, 19, '4.2', 'Comunicación asertiva', 12, 'oaX9oBhwwxg'),
  (2920, 100, 20, '4.3', 'Cómo desarrollar la empatía y comunicación asertiva en el trabajo', 15, '6IJvg6UIjVc'),
  (2921, 100, 21, '4.4', 'Cómo resolver conflictos en el trabajo', 17, 'ztC6Xlu6YTs'),
  (2922, 100, 22, '4.5', 'Cómo evitar conflictos', 17, '0AenIxawNz4'),
  (2923, 100, 23, '4.6', 'Colaboración y trabajo en equipo', 18, 'K3ByuUcMLpI'),
  (2924, 100, 24, '4.7', 'Cómo mejorar la colaboración y trabajo en equipo', 18, 'zAnWtBkExho'),
  (2925, 100, 25, '4.8', 'Conclusión del curso', 2, 'fIWh0DfiSjI');

-- 30. Redacción y ortografía · 25 clases · fuente: https://www.youtube.com/playlist?list=PLGh64CAugD5ZPdBHynWrQ0tl3r00NpDGk
INSERT INTO cursos (id, slug, titulo, resumen, descripcion, categoria_id, nivel, horas, precio, etiqueta, color, icono, instructor, fuente_youtube, estado, fecha_publicacion) VALUES
  (30, 'redaccion-y-ortografia', 'Redacción y ortografía', 'Escribe sin errores siguiendo las normas de la RAE.', 'Mayúsculas, uso de letras, sílabas, acentuación y signos de puntuación.', 4, 'basico', 1, 0.00, NULL, '#2B4C7E', 'pluma', 'Edumediáticos', 'PLGh64CAugD5ZPdBHynWrQ0tl3r00NpDGk', 'publicado', '2026-11-30');
INSERT INTO modulos (id, curso_id, numero, titulo) VALUES
  (101, 30, 1, 'Mayúsculas y letras'),
  (102, 30, 2, 'Sílabas y acentos'),
  (103, 30, 3, 'Signos de puntuación');
INSERT INTO clases (id, modulo_id, posicion, codigo, titulo, duracion_min, video_youtube_id) VALUES
  (3001, 101, 1, '1.1', 'Uso de las mayúsculas', 7, 'hm0ZRhzY9Lk'),
  (3002, 101, 2, '1.2', 'Uso de las minúsculas', 3, '1pTuDE1HItU'),
  (3003, 101, 3, '1.3', 'Uso de la B y V', 5, 'uRVwceEHfqw'),
  (3004, 101, 4, '1.4', 'Uso de la C, S y Z', 6, 'TC174nfkXEk'),
  (3005, 101, 5, '1.5', 'Uso de las letras G y J', 3, 'd2sAKMO9VsI'),
  (3006, 101, 6, '1.6', 'Uso de la letra H', 2, 'yHvqA8ffZKE'),
  (3007, 101, 7, '1.7', 'Uso de las letras M y N', 1, '-3e0DS2h3Sc'),
  (3008, 101, 8, '1.8', 'Uso de la letra R', 2, '0f90e0DEar8'),
  (3009, 101, 9, '1.9', 'Uso de la letra X', 2, '8LkKF3PGC1U'),
  (3010, 101, 10, '1.10', 'Qué son y cómo se usan los dígrafos', 2, 'ZaAtC8hsT0I'),
  (3011, 102, 11, '2.1', 'La división silábica', 3, 'rv5r84Zf5BE'),
  (3012, 102, 12, '2.2', 'Qué son los diptongos y sus ejemplos', 3, 'jwvBnE3zwfU'),
  (3013, 102, 13, '2.3', 'Qué son los triptongos y sus ejemplos', 2, 'h7X1KihZ4NA'),
  (3014, 102, 14, '2.4', 'Qué son los hiatos y sus ejemplos', 2, 'XZHEcamkdFQ'),
  (3015, 102, 15, '2.5', 'El acento: qué es y cuándo se usa', 1, 'aFFEm7Oh8dw'),
  (3016, 102, 16, '2.6', 'Qué es el acento prosódico y su uso', 2, 'AY7orkcCLmg'),
  (3017, 102, 17, '2.7', 'Qué es el acento ortográfico y su uso', 3, 'ZbbyIctgVIQ'),
  (3018, 102, 18, '2.8', 'Qué es el acento diacrítico y su uso', 3, 'AsEbGwlCUog'),
  (3019, 102, 19, '2.9', 'Qué es el acento enfático y su utilización', 2, '3j7pg_gAAoY'),
  (3020, 103, 20, '3.1', 'Cómo usar el punto y sus funciones', 2, 'y3RblGxlgfQ'),
  (3021, 103, 21, '3.2', 'Uso de la coma', 3, 'KpaWnePWVFg'),
  (3022, 103, 22, '3.3', 'Uso del punto y coma', 2, '9zWCyuVjVto'),
  (3023, 103, 23, '3.4', 'Uso de los dos puntos', 1, 'q1CKivIDJW8'),
  (3024, 103, 24, '3.5', 'Uso de las comillas', 2, 'yLmYYlgM6IY'),
  (3025, 103, 25, '3.6', 'Los signos de interrogación y exclamación', 2, '5g0dg_MxY0I');

