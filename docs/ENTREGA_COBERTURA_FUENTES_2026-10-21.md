# Música — Investigación musical abierta y cobertura documental

## Entregado

- `src/lib/ai/sourceCoverage.ts`: clasifica dominios de procedencia sin descartar medios desconocidos, genera cinco rutas de búsqueda multilingües y calcula la cobertura de fuentes realmente citadas.
- `src/lib/ai/research.ts`: incorpora las rutas al prompt de investigación y persiste `coverage` en el resultado. No se cuentan como verificadas las URLs que aportó un usuario pero la herramienta no consultó.
- `tests/source-coverage-local.mjs`: 12 aserciones sin claves de API ni datos personales.
- `npm run test:source-coverage-local`.

## Alcance y limitaciones

La clasificación `otras` **no significa fuente mala**: allí entran blogs pequeños, sellos independientes y medios locales. El indicador de cobertura solo informa de diversidad y temas; no valida la verdad de una afirmación. `verifiedFindings` continúa exigiendo que el enlace haya sido devuelto por la herramienta de búsqueda.

No se ha ejecutado búsqueda web real desde la aplicación ni se ha medido la calidad de los resultados de un modelo. El número de búsquedas internas lo determina la herramienta web; el plan de cinco rutas son instrucciones de investigación, no cinco llamadas garantizadas. La investigación crítica continúa disponible tras la revelación para evitar sesgar reseñas.

## QA ejecutada

- 12/12 aserciones del nuevo módulo.
- `npm run check:static`: correcto.
- `npm run test:semantic-local`: correcto.
- `npm run test:queue-local`: correcto.

Pendientes: TypeScript global, Vitest, Next.js build, OpenAI real, PostgreSQL/Supabase de staging, Android e iPhone.

## Próximos bloques prioritarios

1. Medir y mostrar cobertura en la ficha sin confundir evidencia con verdad.
2. Reintentos dirigidos cuando falten fuentes (con límites de gasto y de llamadas).
3. Auditoría del aislamiento por grupos, permisos temporales y de los disparadores de la cola.
4. Compilación y pruebas integrales reproducibles.
