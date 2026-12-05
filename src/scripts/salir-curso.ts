// "Salir del curso" (Mis cursos y Detalle del curso): DELETE /api/inscripcion { curso: slug }.
// Es reversible: aparece "Deshacer" 8 s (scripts/deshacer.ts) y Deshacer vuelve a inscribir con el mismo avance.
// No se puede salir de un curso aprobado (409, con el mensaje del servidor).
import { estaOcupado, ponerEstado } from './boton';
import { procesar, retroalimentar } from './multimodal';
import { ofrecerDeshacer } from './deshacer';
import { pedirJSON, simulacion } from './util';
import { tx } from './textos';

export async function salirDelCurso(
  boton: HTMLButtonElement,
  slug: string,
  alSalir: () => void | Promise<void>,
  alDeshacer: () => void | Promise<void>,
): Promise<void> {
  if (estaOcupado(boton)) return;
  procesar(boton);
  const sim = simulacion();
  let ok = false;
  let datos: { deshacer?: string | null; mensaje?: string } = {};
  try {
    const r = await pedirJSON<typeof datos>(`/api/inscripcion${sim ? `?simular=${sim}` : ''}`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ curso: slug }),
    });
    ok = r.respuesta.ok;
    datos = r.datos;
  } catch (e) {
    datos.mensaje = (e as Error).message === 'sin-conexion' ? tx('misCursos.salirSinRed') : tx('misCursos.salirFallo');
  }
  if (!ok) {
    retroalimentar(boton, 'error', datos.mensaje ?? tx('misCursos.salirFallo'));
    window.setTimeout(() => ponerEstado(boton, 'normal'), 1500);
    return;
  }
  retroalimentar(null, 'exito-suave', tx('misCursos.saliste'));
  ponerEstado(boton, 'normal');
  await alSalir();
  if (datos.deshacer) {
    ofrecerDeshacer({ texto: tx('misCursos.saliste'), token: datos.deshacer, textoDeshecho: tx('misCursos.salirDeshecho'), alDeshacer });
  }
}
