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
// Lee la conexión de .env (DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME y DB_SSL). Node 22.18+ ejecuta este .ts directamente.
// Otra configuración (p. ej. TiDB Cloud):  npm run db:setup -- --env .env.produccion
// Al final comprueba los conteos esperados (1002 usuarios, 30 cursos, 475 clases, 133 evaluaciones, 459 preguntas).
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql, { type RowDataPacket } from 'mysql2/promise';
import { desfaseNode, opcionesConexion } from '../src/lib/opciones-db.ts';

const SCRIPTS = ['00_schema.sql', '01_cursos_clases.sql', '02_usuarios_inscripciones.sql', '03_cursos_quechua.sql', '04_titulos_quechua.sql', '05_cursos_ingles.sql', '06_evaluaciones.sql', '07_evaluaciones_modulo.sql', '08_usabilidad.sql'];
const carpeta = dirname(fileURLToPath(import.meta.url));

// --env <archivo> (o --env=<archivo>) elige otro archivo de variables; sin él, .env.
const argumentos = process.argv.slice(2);
const iEnv = argumentos.findIndex((a) => a === '--env' || a.startsWith('--env='));
const archivoEnv = iEnv < 0 ? '.env' : argumentos[iEnv]!.includes('=') ? argumentos[iEnv]!.slice(6) : argumentos[iEnv + 1];
if (!archivoEnv || (iEnv >= 0 && !existsSync(archivoEnv))) {
  console.error(`No se encontró el archivo de variables "${archivoEnv ?? ''}". Uso: npm run db:setup -- --env .env.produccion`);
  process.exit(1);
}
if (existsSync(archivoEnv)) process.loadEnvFile(archivoEnv);
console.log(`Conexión: ${archivoEnv} → ${process.env.DB_HOST ?? 'localhost'}${opcionesConexion().ssl ? ' (TLS)' : ''}`);
const base = process.env.DB_NAME ?? 'aulaviva';
if (base !== 'aulaviva') {
  // Los scripts crean y usan "aulaviva" (CREATE DATABASE / USE aulaviva).
  console.error(`DB_NAME es "${base}", pero los scripts de db/ crean la base "aulaviva". Cambia DB_NAME a aulaviva en .env.`);
  process.exit(1);
}

const conexion = await mysql.createConnection({
  ...opcionesConexion(), // host, puerto, usuario, contraseña y TLS si DB_SSL=true
  multipleStatements: true, // cada archivo .sql se envía completo
});
// NOW() y CURDATE() de los scripts en la hora de Node (TiDB Cloud está en UTC).
await conexion.query('SET time_zone = ?', [desfaseNode()]);

// Lo que deben dejar los scripts de db/ (si no, algo no se ejecutó bien).
const ESPERADO = { usuarios: 1002, cursos: 30, clases: 475, evaluaciones: 133, preguntas: 459 } as const;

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
  const distintos = Object.entries(ESPERADO).filter(([tabla, cantidad]) => Number(n[tabla]) !== cantidad);
  if (distintos.length) {
    console.error(`Conteos distintos de lo esperado: ${distintos.map(([t, c]) => `${t} ${n[t]} (se esperaba ${c})`).join(', ')}.`);
    process.exitCode = 1;
  } else {
    console.log('Conteos verificados: 1002 usuarios, 30 cursos, 475 clases, 133 evaluaciones y 459 preguntas.');
  }
} catch (e) {
  console.error(`\nNo se pudo crear la base: ${(e as Error).message}`);
  process.exitCode = 1;
} finally {
  await conexion.end();
}
