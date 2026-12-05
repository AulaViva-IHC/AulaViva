// Conexión a MySQL (local) o TiDB Cloud (producción): UN solo pool para todo el proyecto (solo servidor).
// Lo usa únicamente src/lib/repositorio.ts. Las credenciales salen de .env o de las variables del sistema
// (Render): ver .env.example. Con DB_SSL=true la conexión va cifrada con TLS (src/lib/opciones-db.ts).
import { existsSync } from 'node:fs';
import mysql, { type Pool } from 'mysql2/promise';
import { desfaseNode, opcionesConexion } from './opciones-db';

// Node lee el .env por sí mismo; las variables del sistema tienen prioridad.
if (!process.env.DB_NAME && existsSync('.env')) process.loadEnvFile('.env');

function crearPool(): Pool {
  const pool = mysql.createPool({
    ...opcionesConexion(),
    database: process.env.DB_NAME ?? 'aulaviva',
    connectionLimit: 10,
    // DECIMAL (precio, nota) llega como número, no como texto.
    decimalNumbers: true,
  });
  // Cada conexión nueva usa la zona de Node: NOW() y las fechas que escribe Node quedan en la misma hora.
  // Se usa el pool interno (de callbacks): mysql2 encola este SET antes de la primera consulta de la conexión.
  pool.pool.on('connection', (conexion) => {
    conexion.query('SET time_zone = ?', [desfaseNode()], (error) => {
      if (error) console.error('No se pudo fijar la zona horaria de la conexión:', error.message);
    });
  });
  return pool;
}

// En desarrollo Vite recarga los módulos al guardar: guardarlo en globalThis evita abrir pools nuevos.
const global = globalThis as typeof globalThis & { __aulavivaPool?: Pool };
export const db: Pool = (global.__aulavivaPool ??= crearPool());
