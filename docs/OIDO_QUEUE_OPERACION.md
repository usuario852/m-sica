# Operación segura de Oído automático

1. Ejecutar migraciones en staging y confirmar tabla `ai_work_queue`.
2. Configurar `CRON_SECRET` en el hosting. No ponerlo en código ni enviarlo por chat.
3. Asegurar que el plan permite `/api/cron/oido` cada diez minutos. Si no, usar una frecuencia permitida o un programador externo autorizado.
4. Al revelar, la transacción crea `album_research`. El cron ejecuta búsqueda pública y encola `album_story` para el siguiente turno.
5. Inspeccionar `SELECT kind,status,attempts,available_at,last_error FROM ai_work_queue ORDER BY id DESC LIMIT 20` en staging. No compartir IDs de usuarios ni contenido privado.
6. Si faltan credenciales, las tareas permanecen pendientes. Los errores de proveedor no se guardan con texto privado; se registra una categoría.
7. Para recuperar fallos tras revisar causa, un operador autorizado puede reactivar selectivamente un job `failed` en staging; no hacer actualizaciones masivas en producción.
8. Los hechos no documentados deben aparecer como hipótesis, nunca como citas o afirmaciones verificadas.
