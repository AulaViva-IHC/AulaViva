// Tareas de la semana ("Esta semana" del login e Inicio, "Vence pronto" de Notificaciones).
// SIN base de datos: no hay tabla de tareas todavía. Lo lee solo src/lib/repositorio.ts.

export interface TareaFija {
  usuarioId: number;
  titulo: string;
  cursoId: number;
  /** Días que faltan desde hoy: 0 = vence hoy. Relativo para que nunca "caduque". */
  venceEnDias: number;
}

// Gonzalo Barreto (id 1). Ids de curso de db/01_cursos_clases.sql: 9 = Figma, 17 = Excel básico, 1 = Python.
export const tareasFijas: readonly TareaFija[] = [
  { usuarioId: 1, titulo: 'Cuestionario del Módulo 4', cursoId: 9, venceEnDias: 0 },
  { usuarioId: 1, titulo: 'Práctica de fórmulas básicas', cursoId: 17, venceEnDias: 2 },
  { usuarioId: 1, titulo: 'Ejercicios de condicionales y bucles', cursoId: 1, venceEnDias: 4 },
];

/** Lo que muestra el panel del login y del registro a quien aún no inició sesión. */
export const tareasEjemplo = [
  { titulo: 'Cuestionario del Módulo 4', curso: 'Diseño de interfaces con Figma', venceEnDias: 0 },
  { titulo: 'Práctica de fórmulas básicas', curso: 'Excel básico', venceEnDias: 2 },
  { titulo: 'Ejercicios de condicionales y bucles', curso: 'Python desde cero', venceEnDias: 4 },
];
