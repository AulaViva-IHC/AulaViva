// Tareas de la semana ("Esta semana" del login e Inicio, "Vence pronto" de Notificaciones).
// SIN base de datos: no hay tabla de tareas todavía. Lo lee solo src/lib/repositorio.ts.
// El título de cada tarea es una clave de i18n (semana.tareas.*); el del curso sale de la base en el idioma elegido.

export interface TareaFija {
  usuarioId: number;
  /** Clave de semana.tareas en los diccionarios ("cuestionario" → "Cuestionario del Módulo 4"). */
  clave: string;
  cursoId: number;
  /** Días que faltan desde hoy: 0 = vence hoy. Relativo para que nunca "caduque". */
  venceEnDias: number;
}

// Gonzalo Barreto (id 1). Ids de curso de db/01_cursos_clases.sql: 9 = Figma, 17 = Excel básico, 1 = Python.
export const tareasFijas: readonly TareaFija[] = [
  { usuarioId: 1, clave: 'cuestionario', cursoId: 9, venceEnDias: 0 },
  { usuarioId: 1, clave: 'practica', cursoId: 17, venceEnDias: 2 },
  { usuarioId: 1, clave: 'ejercicios', cursoId: 1, venceEnDias: 4 },
];

/** Lo que muestra el panel del login y del registro a quien aún no inició sesión (las mismas tres). */
export const tareasEjemplo: readonly Omit<TareaFija, 'usuarioId'>[] = tareasFijas.map(({ usuarioId: _, ...t }) => t);
