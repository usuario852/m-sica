# Música — Auditoría de alcance y primer bloque consolidado (21-10-2026)

## Decisiones del producto

Beta privada primero. Todas las funciones imprescindibles antes de darla por terminada: Oído transversal, Wrapped, juegos, estadísticas, notificaciones y reproducción. Android prioritario sin degradar iPhone. Mantener tipografía, diseño y motion existentes. Importaciones parciales permitidas, con comparación de cambios; correcciones solo del propietario y auditadas. La investigación debe abarcar artistas minoritarios, citar fuentes, distinguir hechos e hipótesis y no inventar evidencia. La IA debe procesar cambios automáticamente sin depender de visitar una pantalla. Memoria aislada por club. Notas históricas corregidas actualizan archivo, promedios y Wrapped, con aviso discreto y auditoría.

## Bloque implementado en esta entrega

- Migración `013_ai_work_queue`: cola persistente de tareas, idempotente por álbum, club y tipo de trabajo.
- La revelación encola investigación pública del álbum **en la misma transacción**; reintentar la revelación repara la ausencia de trabajo sin duplicar tareas.
- `processOneAiJob`: ejecuta una tarea por invocación, primero investigación con búsqueda web y luego ficha editorial; comprueba membresía vigente del actor, no consulta notas privadas durante la investigación.
- Ruta `/api/cron/oido` exige `CRON_SECRET` y devuelve respuesta `no-store`.
- Programación en `vercel.json` cada 10 minutos. Requiere que el plan de hosting permita esa frecuencia; no equivale a una ejecución verificada en Vercel.
- Reclamo de trabajo con `FOR UPDATE SKIP LOCKED`, lease de 4 minutos, hasta 4 intentos, backoff y estado de fallo consultable. La cola persiste si el servidor se reinicia.
- Regresión nativa `npm run test:queue-local`, integrada en CI.

## Hallazgos importantes y límites

1. **Bloqueo crítico:** sin instalación limpia de dependencias y build global no se puede afirmar que Música esté lista. Las comprobaciones sintácticas no verifican tipos entre módulos ni rutas Next.js.
2. **Bloqueo crítico:** no hay ejecución con PostgreSQL de staging ni simulación real de concurrencia. Probar migraciones 010–013 en una copia antes de producción.
3. **Bloqueo alto:** la investigación web y la ficha no se han ejecutado con claves reales de OpenAI. La cola es un disparador verificable, no una garantía de calidad editorial.
4. **Bloqueo alto:** el proyecto configura `AI_MODEL` por defecto como `gpt-4o`. El deseo de utilizar modelos GPT-6/6.1 no puede asumirse compatible con el API ni con los identificadores de modelo disponibles. Debe verificarse contra la cuenta y documentación de API antes de cambiarlo.
5. **Bloqueo alto:** el presupuesto tiene un límite predeterminado de USD 10 al mes y USD 0.25 al día por usuario. El nuevo requisito elimina el límite deseado, pero **no** se han desactivado los topes de seguridad de forma automática. Definir límites de protección configurables, costes y alertas antes de habilitar consumo real.
6. **Bloqueo alto:** el trabajo en segundo plano depende de un cron habilitado y de `CRON_SECRET`. Si no está configurado, queda en cola; no se ejecuta silenciosamente.
7. **Bloqueo medio:** si el actor de una tarea deja el grupo, el trabajo falla tras cuatro intentos. Pendiente selección segura de otro propietario activo.
8. **Bloqueo medio:** si un álbum cambia de metadatos tras completar investigación, la cola terminada no se reabre automáticamente. Pendiente política de invalidación versionada.
9. **Bloqueo medio:** el procesamiento editorial solo se activa tras revelar el álbum, para evitar sesgar las reseñas; enriquecimiento neutral de metadatos/portadas durante la escucha sigue siendo un trabajo separado.
10. **Bloqueo alto de producto:** juegos, reproducción, notificaciones, estadísticas y Wrapped requieren pruebas de recorrido completas en Android/iPhone; su presencia en el código no equivale a experiencia verificada.
11. **Bloqueo alto de producto:** las reimportaciones deben mostrar un diff real antes de aprobar cambios; no se certifica aquí su integridad.
12. **Privacidad:** la memoria por grupo debe tener permisos, borrado y aislamiento comprobados. No mezclar chat privado ni reseñas ocultas en la investigación pública.

## Pruebas ejecutadas en esta entrega

- `npm run test:queue-local`: 9 aserciones (en cola, reclamo, lease, reintentos y cierre).
- `npm run check:static`: todos los verificadores existentes pasaron.
- `npm run test:semantic-local`: 17/17 escenarios sintéticos.
- `npm run test:smoke`: 17 aserciones.
- También se ejecutaron pruebas locales de parser iPhone, ventanas de ciclos, evidencias, revisión semántica, bandeja pendiente, vinculación, persistencia y CSV.
- Transpilación sintáctica de 164 archivos TS/TSX (src + tests): 0 diagnósticos.
- **No ejecutado:** `npm ci`, Vitest integral, `npm run typecheck`, `npm run build`, migración real, pruebas de navegador, pruebas de API OpenAI.

## Puerta de salida de beta

No publicar sin: `npm ci` limpio, TypeScript completo, Vitest, build Next.js, migraciones en staging, E2E de club completo, reimportación con diff, auditoría de privacidad, validación en Android Chrome y Safari iPhone, y pruebas reales de las funciones imprescindibles.

## Configuración pendiente

- Hosting con cron permitido y `CRON_SECRET` configurado en secretos del servidor.
- `DATABASE_URL` de staging, no producción, para ensayos.
- Clave API introducida en el hosting, no en chat ni ZIP.
- Confirmación del identificador de modelo realmente disponible por API y de límites de coste/alertas.
