// Ayuda común de las APIs del administrador (los archivos con "_" no son rutas).
// Cada API revisa la sesión por su cuenta: 401 sin sesión, 403 si no es admin.
import type { Usuario } from '../../../lib/repositorio';
import { json } from '../../../lib/respuestas';
import { t } from '../../../i18n';
import { idiomaInterfaz } from '../../../lib/contexto';

export function soloAdmin(usuario: Usuario | null | undefined): Response | null {
  if (!usuario) return json({ error: 'sin-sesion', mensaje: t(idiomaInterfaz(), 'comun.sesionTerminada') }, 401);
  if (usuario.rol !== 'admin') return json({ error: 'sin-permiso', mensaje: t(idiomaInterfaz(), 'api.soloAdmin') }, 403);
  return null;
}
