# Música — Afinidades del club

## Cambios
- Nueva sección **Afinidades del club** dentro de Oído > Juegos, sin alterar CSS global, tipografía, barra líquida ni el diseño existente.
- Calcula coincidencia por pares a partir de puntuaciones originales de discos revelados; exige dos ciclos comunes y muestra muestra y diferencia media para no exagerar resultados.
- Fórmula descriptiva: `100 × (1 − diferencia media / 9)`, redondeada. No representa compatibilidad psicológica.
- Evita preguntas de «¿Quién escribió esto?» cuando el texto contiene el nombre de un integrante, para reducir pistas obvias.
- Nuevas pruebas unitarias en `tests/affinity.test.ts`.

## Límites y pendientes
- La compilación de Next.js y Vitest no se han ejecutado: faltan dependencias instaladas en el entorno.
- No se ha conectado ni modificado Supabase de producción.
- Se recomienda validar con datos anonimizados y teléfonos Android/iPhone antes de desplegar.
- Próxima fase: juegos cooperativos, retos y Wrapped anual; mantener el cálculo sobre datos revelados y sin usar notas secretas.
