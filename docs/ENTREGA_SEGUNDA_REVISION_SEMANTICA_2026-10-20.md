# Segunda revisión semántica de Oído — 20 octubre 2026

## Implementado
- Después de cada primera extracción válida por ventana, se realiza una segunda llamada independiente `import_review` a OpenAI con la conversación original y el resultado inicial.
- La segunda respuesta solo puede **marcar dudas** mediante ids de mensajes existentes; nunca puede escribir notas, autores, reseñas o álbumes.
- La validación rechaza respuestas malformadas, ids fuera de la ventana, razones vacías y volúmenes anómalos de observaciones.
- Si falla la segunda llamada o su validación, las puntuaciones afectadas quedan pendientes de confirmación del propietario; la importación no confía ciegamente en la primera extracción.
- La evidencia y el texto original se mantienen sin cambios. El administrador revisa las dudas en el borrador existente.

## Comprobaciones ejecutadas
- `npm run test:semantic-review-local`: 9/9.
- `npm run test:semantic-local`: 17/17.
- `npm run check:static`: aprobado.
- `npm run test:smoke` y `npm run test:import-local`: aprobados.
- `tsc` estricto aislado de `semanticReview.ts`: aprobado.

## Limitaciones
- No se ha realizado llamada real a OpenAI, compilación integral de Next.js ni pruebas contra Supabase.
- La segunda revisión incrementa las llamadas y el coste por ventana.
- Una observación asociada a un mensaje que no se vinculó a ninguna reseña puede no aparecer como revisión de esa reseña. Se necesita ampliar la interfaz de auditoría por ciclo.
- Los mensajes de WhatsApp son datos no confiables: no deben controlar instrucciones ni operaciones del servidor.
- No ejecutar migraciones ni modificar producción sin respaldo y staging.
