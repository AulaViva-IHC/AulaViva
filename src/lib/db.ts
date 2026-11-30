// Conexión a MySQL: UN solo pool para todo el proyecto (solo servidor).
// Lo usa únicamente src/lib/repositorio.ts. Las credenciales salen de .env (ver .env.example).
import { existsSync } from 'node:fs';
import mysql, { type Pool } from 'mysql2/promise';

// Node lee el .env por sí mismo; las variables del sistema tienen prioridad.
if (!process.env.DB_NAME && existsSync('.env')) process.loadEnvFile('.env');

function crearPool(): Pool {
  return mysql.createPool({
    host: process.env.DB_HOST ?? 'localhost',
    port: Number(process.env.DB_PORT ?? 3306),
    user: process.env.DB_USER ?? 'root',
    password: process.env.DB_PASSWORD ?? '',
    database: process.env.DB_NAME ?? 'aulaviva',
    connectionLimit: 10,
    // Las fechas DATETIME se leen y se escriben en la hora local del servidor (la misma que usa NOW()).
    timezone: 'local',
    // DECIMAL (precio, nota) llega como número, no como texto.
    decimalNumbers: true,
  });
}

// En desarrollo Vite recarga los módulos al guardar: guardarlo en globalThis evita abrir pools nuevos.
const global = globalThis as typeof globalThis & { __aulavivaPool?: Pool };
export const db: Pool = (global.__aulavivaPool ??= crearPool());
