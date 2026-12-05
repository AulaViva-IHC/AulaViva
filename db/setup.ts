// npm run db:setup  →  crea la base "aulaviva" desde cero ejecutando, en orden:
//   00_schema.sql               (BORRA la base si existe y crea todas las tablas)
//   01_cursos_clases.sql        (30 cursos, sus módulos y sus clases con el ID de YouTube)
//   02_usuarios_inscripciones.sql (cuentas de prueba, 1000 estudiantes, inscripciones y avance)
//   03_cursos_quechua.sql       (columnas resumen_qu y descripcion_qu con el resumen y la descripción de los 30 cursos en quechua)
//   04_titulos_quechua.sql      (columna titulo_qu con el título de los 30 cursos en quechua; los nombres propios quedan igual)
//   05_cursos_ingles.sql        (columnas titulo_en, resumen_en y descripcion_en con los 30 cursos en inglés)
//   06_evaluaciones.sql         (evaluación final de los 30 cursos: 5 preguntas con 4 opciones; columna preguntas.clase_id)
//   07_evaluaciones_modulo.sql  (103 evaluaciones de módulo con 3 preguntas; evaluaciones.modulo_id y tiempo_pregunta_seg,
//                                intentos_evaluacion.evaluacion_id; la evaluación final es la de modulo_id NULL)
//   08_usabilidad.sql           (usuarios.activo, vistas_video, orden y reloj de cada intento, respuestas confirmadas
//                                y acciones_deshacer: heurísticas de Nielsen y evaluaciones por módulo)
// Lee la conexión de .env (DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME). Node 22.18+ ejecuta este .ts directamente.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql, { type RowDataPacket } from 'mysql2/promise';

const SCRIPTS = ['00_schema.sql', '01_cursos_clases.sql', '02_usuarios_inscripciones.sql', '03_cursos_quechua.sql', '04_titulos_quechua.sql', '05_cursos_ingles.sql', '06_evaluaciones.sql', '07_evaluaciones_modulo.sql', '08_usabilidad.sql'];
const carpeta = dirname(fileURLToPath(import.meta.url));

if (existsSync('.env')) process.loadEnvFile('.env');
const base = process.env.DB_NAME ?? 'aulaviva';
if (base !== 'aulaviva') {
  // Los scripts crean y usan "aulaviva" (CREATE DATABASE / USE aulaviva).
  console.error(`DB_NAME es "${base}", pero los scripts de db/ crean la base "aulaviva". Cambia DB_NAME a aulaviva en .env.`);
  process.exit(1);
}

const conexion = await mysql.createConnection({
  host: process.env.DB_HOST ?? 'localhost',
  port: Number(process.env.DB_PORT ?? 3306),
  user: process.env.DB_USER ?? 'root',
  password: process.env.DB_PASSWORD ?? '',
  multipleStatements: true, // cada archivo .sql se envía completo
});

try {
  for (const archivo of SCRIPTS) {
    const inicio = performance.now();
    process.stdout.write(`Ejecutando db/${archivo}… `);
    await conexion.query(readFileSync(join(carpeta, archivo), 'utf8'));
    console.log(`listo (${((performance.now() - inicio) / 1000).toFixed(1)} s)`);
  }
  const [filas] = await conexion.query<RowDataPacket[]>(
    `SELECT (SELECT COUNT(*) FROM aulaviva.cursos) AS cursos, (SELECT COUNT(*) FROM aulaviva.modulos) AS modulos,
            (SELECT COUNT(*) FROM aulaviva.clases) AS clases, (SELECT COUNT(*) FROM aulaviva.usuarios) AS usuarios,
            (SELECT COUNT(*) FROM aulaviva.inscripciones) AS inscripciones,
            (SELECT COUNT(*) FROM aulaviva.progreso_clases) AS completadas,
            (SELECT COUNT(*) FROM aulaviva.evaluaciones) AS evaluaciones, (SELECT COUNT(*) FROM aulaviva.preguntas) AS preguntas`,
  );
  const n = filas[0];
  console.log(
    `Base "aulaviva" lista: ${n.cursos} cursos, ${n.modulos} módulos, ${n.clases} clases, ${n.usuarios} usuarios, ` +
      `${n.inscripciones} inscripciones, ${n.completadas} clases completadas y ${n.evaluaciones} evaluaciones con ${n.preguntas} preguntas.`,
  );
} catch (e) {
  console.error(`\nNo se pudo crear la base: ${(e as Error).message}`);
  process.exitCode = 1;
} finally {
  await conexion.end();
}
