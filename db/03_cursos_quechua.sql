-- AulaViva · 03_cursos_quechua.sql
-- Resumen y descripción de los 30 cursos en quechua chanka. El título del curso se queda en el original (español).
-- Traducción aproximada: conviene que la revise un hablante de quechua. Ejecutar después de 00, 01 y 02.
USE aulaviva;

-- TiDB Cloud no deja ubicar una columna AFTER otra que se agrega en el mismo ALTER: van en ALTER separados (mismo orden final).
ALTER TABLE cursos ADD COLUMN resumen_qu VARCHAR(255) NULL AFTER descripcion;
ALTER TABLE cursos ADD COLUMN descripcion_qu TEXT NULL AFTER resumen_qu;

UPDATE cursos SET resumen_qu = 'Python nisqapi programayta yachay, sapa pasopi ejerciciokunawan.', descripcion_qu = 'Python churaymanta condicionalkunakama, bucleskunakama, sapa temapi ejercicio practicokunawan.' WHERE id = 1;
UPDATE cursos SET resumen_qu = 'Huk redpi internetpipas willakuy imaynam purisqanta hamutay.', descripcion_qu = 'IP pública privadapas, DNS, puertokuna, modelo OSI, switchkuna, fibra óptica, VLANkunapas, chiqap ejemplokunawan.' WHERE id = 2;
UPDATE cursos SET resumen_qu = 'Machine learning ima kasqanta, redes neuronales imaynam yachasqanta riqsiy.', descripcion_qu = 'Aprendizaje supervisadomanta redes neuronaleskunakama, simikunapa procesamienton, modelos de lenguaje (LLM) nisqakunapas.' WHERE id = 3;
UPDATE cursos SET resumen_qu = 'HTML CSS-wan ñawpaq página webniykita ruway.', descripcion_qu = 'Etiquetakuna, estilokuna, colorkuna, margenkuna, Flexbox; tukupaypitaq huk página web hunta, adaptable.' WHERE id = 4;
UPDATE cursos SET resumen_qu = 'JavaScript-wan página webniykikunata kawsachiy.', descripcion_qu = 'Funcionkuna, eventokuna, arreglokuna, condicionalkuna, bucleskuna, objetokunapas, navegadorpi ejercicio practicokunawan.' WHERE id = 5;
UPDATE cursos SET resumen_qu = 'Base de datoskunata ruway, SQL-wan willakuykunata maskay.', descripcion_qu = 'Churay, tablakuna, datokunata yapay, WHERE, GROUP BY, llaves foráneaskunawan consultakunapas.' WHERE id = 6;
UPDATE cursos SET resumen_qu = 'Codigoykipa versionninkunata kamachiy, GitHub-pi churay.', descripcion_qu = 'Git churay, configuraypas, ramakuna, GitHub Pages, repositorioykikunapaq allin ruwakunapas.' WHERE id = 7;
UPDATE cursos SET resumen_qu = 'GNU/Linux terminalpi comandokunata allinta llamkachiy.', descripcion_qu = 'Directoriokunapi puriy, archivokunata allichay, procesokuna, maskaykuna, pipe nisqakuna, permisokunapas.' WHERE id = 8;
UPDATE cursos SET resumen_qu = 'Figma-pi chuya pantallakunata prototipokunatapas diseñay.', descripcion_qu = 'Interfaz, frameskuna, tipografía, grillas, Auto Layout, componentekuna, variantekuna, prototipadopas.' WHERE id = 9;
UPDATE cursos SET resumen_qu = 'Huk diseño allin llamkananpaq kamachikunata yachay.', descripcion_qu = 'Elemento básicokuna, imagenkuna, composición, marcapa identidadnin, tipografía, colorpa teorianpas.' WHERE id = 10;
UPDATE cursos SET resumen_qu = 'Fotokunata allichay, ejercicio practicokunawan diseñokunata ruway.', descripcion_qu = 'Mesa de trabajo, recortekuna, pluma, redes socialespaq diseño, mockupkuna, curvaskuna, retoquepas.' WHERE id = 11;
UPDATE cursos SET resumen_qu = 'Ilustración vectorialkunata logokunatapas ruway.', descripcion_qu = 'Pluma, texto, buscatrazos, distorsión, plumawan práctica, ilustración técnicakunapas.' WHERE id = 12;
UPDATE cursos SET resumen_qu = 'Presentacionkunata, infografiakunata, publicacionkunata ruway, mana ñawpaqmanta yachaspapas.', descripcion_qu = 'Cuentaykita kichay, presentacionkunata infografiakunatapas diseñay, computadorapi celularpipas llamkay.' WHERE id = 13;
UPDATE cursos SET resumen_qu = 'Llamkachiqkunata yuyaspa productokunata diseñay.', descripcion_qu = 'UX UI ima kasqan, usabilidad, llamkachiqkunawan rimanakuy, wireframekuna, UI kamachikuna, prototipokunapas.' WHERE id = 14;
UPDATE cursos SET resumen_qu = 'Videoykikunata huk programa profesional mana qullqiyuqwan editay.', descripcion_qu = 'Línea de tiempo, clipkuna, fotogramas clave, títulokuna, utqaynin, Fusion, colorta allichaypas.' WHERE id = 15;
UPDATE cursos SET resumen_qu = 'Tablas dinámicas dashboardkunawan datokunata huñuy, qawapaypas.', descripcion_qu = 'Tablas dinámicas qallariymanta, huñuy, filtray, campos calculadoskuna, ventaspaq inventariopaqpas dashboardkuna.' WHERE id = 16;
UPDATE cursos SET resumen_qu = 'Excelpa fórmulankunata, gráficonkunata, funcion necesariokunatapas yachay.', descripcion_qu = 'Fórmulakuna, gráficokuna, función SI, BUSCARV, formato condicional, validación, tablas dinámicaskunapas.' WHERE id = 17;
UPDATE cursos SET resumen_qu = 'Datokunata reporte interactivokunaman tikray.', descripcion_qu = 'Ñawpaq pasokuna, Power Query, modelo en estrella, DAX, dashboard huntakunapas.' WHERE id = 18;
UPDATE cursos SET resumen_qu = 'Ñawpaq campaña digitalniykikunata planificay, qallarichiypas.', descripcion_qu = 'Inbound outboundpas, campañakunata planificay, SEO, Facebook Ads, landing pagekuna, email marketingpas.' WHERE id = 19;
UPDATE cursos SET resumen_qu = 'Lean Canvaswan negocio modeloykita diseñay, chiqanchaypas.', descripcion_qu = 'Lean Canvas paso a paso, hipotesiskunata chiqanchay, planificay, proyectota riqsichiypas.' WHERE id = 20;
UPDATE cursos SET resumen_qu = 'Qullqiykita allichay, manukunamanta lluqsiy, engañokunatapas harkakuy.', descripcion_qu = 'Qullqipi allin costumbrekuna, presupuesto, tarjeta de créditokuna, manukuna, segurokuna, engañokunata harkaypas.' WHERE id = 21;
UPDATE cursos SET resumen_qu = 'Huk negociopa estados financieronkunata ñawinchay, hamutaypas.', descripcion_qu = 'Cuentakuna, balance general, estado de resultados, razones financieraskuna, análisis, asientos contableskunapas.' WHERE id = 22;
UPDATE cursos SET resumen_qu = 'Scrumwan equipopi proyectokunata kamachiy.', descripcion_qu = 'Agilidad, artefactokuna, rolkuna, sprint, daily, review, retrospectiva, refinamientopas.' WHERE id = 23;
UPDATE cursos SET resumen_qu = 'Chuyata rimay, aswan allintapas uyariy.', descripcion_qu = 'Rimanakuypa elementonkuna estilonkunapas, asertividad, harkakuykuna, argumentay, allinta uyariy, mana simiwan rimaypas.' WHERE id = 24;
UPDATE cursos SET resumen_qu = 'Achka runakunapa ñawpaqninpi mana manchakuspa rimay.', descripcion_qu = 'Discursopa estructuran, imaynam qallariy tukuypas, kunka, cuerpowan rimay, presentacionkunapas.' WHERE id = 25;
UPDATE cursos SET resumen_qu = 'Allin umalliqpa atiyninkunata wiñachiy.', descripcion_qu = 'Umalliypa teoriankuna estilonkunapas, umalliqpa atiyninkuna, decisionkunata akllay, equipokunata kamachiypas.' WHERE id = 26;
UPDATE cursos SET resumen_qu = 'Hatun ruwaq equipokunata kamay, yanapaypas.', descripcion_qu = 'Grupokuna equipokunapas, etapankuna, hatun ruwaq equipokuna, confianza, grupopa yuyaynin, equipokunapaq coachingpas.' WHERE id = 27;
UPDATE cursos SET resumen_qu = 'Ñawpachinaykikunata akllay, yuyayniykita huñuy, aswan achkata ruway.', descripcion_qu = 'Eisenhowerpa matriznin, objetivos SMART, ruwanakunapa listan, distraccionkuna, kawsaypi equilibriopas.' WHERE id = 28;
UPDATE cursos SET resumen_qu = 'Emocionniykikunata riqsiy, kamachiypas.', descripcion_qu = 'Inteligencia emocionalpa modelonkuna, kikinta riqsikuy, estrés, resiliencia, empatía, conflictokunata allichaypas.' WHERE id = 29;
UPDATE cursos SET resumen_qu = 'RAE-pa kamachikuyninkunata qatispa mana pantaspa qillqay.', descripcion_qu = 'Mayúsculakuna, letrakunata churay, silabakuna, acentuación, puntuación signokunapas.' WHERE id = 30;

-- Comprobación: SELECT COUNT(*) FROM cursos WHERE resumen_qu IS NOT NULL;  -- 30
