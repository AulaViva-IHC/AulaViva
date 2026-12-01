-- AulaViva · 04_titulos_quechua.sql
-- Título de los 30 cursos en quechua chanka. Los nombres propios (Python, Figma, Excel, Git…) no se traducen.
-- Traducción aproximada: conviene que la revise un hablante de quechua. Ejecutar después de 03.
USE aulaviva;

ALTER TABLE cursos ADD COLUMN titulo_qu VARCHAR(150) NULL AFTER titulo;

UPDATE cursos SET titulo_qu = 'Python qallariymanta' WHERE id = 1;
UPDATE cursos SET titulo_qu = 'Redkunapa sapinkuna' WHERE id = 2;
UPDATE cursos SET titulo_qu = 'Inteligencia artificialman yaykuy' WHERE id = 3;
UPDATE cursos SET titulo_qu = 'HTML CSS qallariymanta' WHERE id = 4;
UPDATE cursos SET titulo_qu = 'Qallariqkunapaq JavaScript' WHERE id = 5;
UPDATE cursos SET titulo_qu = 'MySQL-wan base de datoskuna' WHERE id = 6;
UPDATE cursos SET titulo_qu = 'Git GitHubpas' WHERE id = 7;
UPDATE cursos SET titulo_qu = 'Linux terminalpas' WHERE id = 8;
UPDATE cursos SET titulo_qu = 'Figma-wan interfazkunata diseñay' WHERE id = 9;
UPDATE cursos SET titulo_qu = 'Diseño gráficopa sapinkuna' WHERE id = 10;
UPDATE cursos SET titulo_qu = 'Photoshop qallariymanta' WHERE id = 11;
UPDATE cursos SET titulo_qu = 'Illustrator qallariymanta' WHERE id = 12;
UPDATE cursos SET titulo_qu = 'Canva-wan diseñay' WHERE id = 13;
UPDATE cursos SET titulo_qu = 'UX qallariymanta' WHERE id = 14;
UPDATE cursos SET titulo_qu = 'DaVinci Resolve-wan video editay' WHERE id = 15;
UPDATE cursos SET titulo_qu = 'Excel-wan datokunata qawapay' WHERE id = 16;
UPDATE cursos SET titulo_qu = 'Excel: qallariy yachaykuna' WHERE id = 17;
UPDATE cursos SET titulo_qu = 'Power BI qallariymanta' WHERE id = 18;
UPDATE cursos SET titulo_qu = 'Marketing digital yachay' WHERE id = 19;
UPDATE cursos SET titulo_qu = 'Negociota qallariy, modelo Canvaspas' WHERE id = 20;
UPDATE cursos SET titulo_qu = 'Qullqiykita allichay' WHERE id = 21;
UPDATE cursos SET titulo_qu = 'Contabilidad qallariy' WHERE id = 22;
UPDATE cursos SET titulo_qu = 'Scrum, metodologías ágileskunapas' WHERE id = 23;
UPDATE cursos SET titulo_qu = 'Allin rimanakuy' WHERE id = 24;
UPDATE cursos SET titulo_qu = 'Achka runakunapa ñawpaqninpi rimay' WHERE id = 25;
UPDATE cursos SET titulo_qu = 'Umalliy' WHERE id = 26;
UPDATE cursos SET titulo_qu = 'Equipopi llamkay' WHERE id = 27;
UPDATE cursos SET titulo_qu = 'Pachata kamachiy' WHERE id = 28;
UPDATE cursos SET titulo_qu = 'Emocionkunata kamachiy' WHERE id = 29;
UPDATE cursos SET titulo_qu = 'Allin qillqay, ortografíapas' WHERE id = 30;

-- Comprobación: SELECT COUNT(*) FROM cursos WHERE titulo_qu IS NOT NULL;  -- 30
