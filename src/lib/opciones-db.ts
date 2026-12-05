// Opciones de conexión a MySQL / TiDB compartidas por el pool (src/lib/db.ts) y por db/setup.ts.
// Solo servidor. Lee las variables DB_* del entorno (ver .env.example).
import type { ConnectionOptions } from 'mysql2/promise';

/**
 * DB_SSL=true → TLS obligatorio (TiDB Cloud lo exige): TLS 1.2 o superior y certificado del servidor
 * verificado con los certificados raíz del sistema. Sin DB_SSL (MySQL local) se conecta sin TLS.
 */
export function opcionesSsl(): ConnectionOptions['ssl'] {
  return /^(true|1|si|sí)$/i.test(process.env.DB_SSL ?? '') ? { minVersion: 'TLSv1.2', rejectUnauthorized: true } : undefined;
}

/**
 * Desfase de la hora de Node como zona de MySQL ("-05:00" en Lima). Cada conexión hace SET time_zone con él:
 * así NOW() del servidor de base de datos (TiDB está en UTC) y las fechas que escribe Node (timezone: 'local')
 * hablan de la misma hora. Con TZ=America/Lima (Render) o en una PC de Perú da "-05:00" (Perú no tiene horario de verano).
 */
export function desfaseNode(fecha = new Date()): string {
  const min = -fecha.getTimezoneOffset();
  const abs = Math.abs(min);
  return `${min < 0 ? '-' : '+'}${String(Math.floor(abs / 60)).padStart(2, '0')}:${String(abs % 60).padStart(2, '0')}`;
}

/** Conexión base (sin base de datos elegida) con las variables DB_* del entorno. */
export function opcionesConexion(): ConnectionOptions {
  return {
    host: process.env.DB_HOST ?? 'localhost',
    port: Number(process.env.DB_PORT ?? 3306),
    user: process.env.DB_USER ?? 'root',
    password: process.env.DB_PASSWORD ?? '',
    ssl: opcionesSsl(),
    // Las fechas DATETIME se leen y se escriben en la hora local de Node (la misma que NOW() tras SET time_zone).
    timezone: 'local',
  };
}
