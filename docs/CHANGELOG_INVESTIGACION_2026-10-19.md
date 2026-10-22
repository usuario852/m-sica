# Cambios: investigacion musical transversal

**Objetivo:** que Oído encuentre enlaces y utilice información pública de muchas fuentes —incluidos álbumes minoritarios— sin cambiar el diseño de Música, anticipar valoraciones o tocar reseñas reales.

## Implementado en esta copia

- Investigador web con la API Responses de OpenAI y la herramienta `web_search`, preparado para activar más adelante con `OPENAI_API_KEY`.
- Diversidad de fuentes (sellos, Bandcamp, entrevistas, medios locales en varios idiomas, crítica general), sin dependencia obligatoria de portales concretos.
- Lista de evidencias cortas con URL que la herramienta web haya declarado consultar. Si hay poco material, se marca investigación limitada o sin evidencia.
- Dos etapas diferidas: investigación web en caché -> artículo de revista con Wikipedia/Discogs/Wikidata más hallazgos de la web.
- Estricto bloqueo de investigación crítica hasta el estado `revealed`, también al ejecutar funciones en servidor.
- Propietario: incorporar hasta ocho fuentes HTTPS por álbum y solicitar una nueva búsqueda. La nueva fuente no se considera verificada hasta que la búsqueda la utilice.
- Fuente añadida o investigación reiniciada: se invalidan salidas de IA del álbum; no se cambian datos de ciclos, reseñas, notas ni Wrapped.
- Se eliminó un disparador de generación anticipada desde el Inicio.
- Reserva presupuestaria para costes de consulta web; valor configurable en `.env.example`.
- Pruebas unitarias nuevas para validación de URL, procedencia de las fuentes, rechazo de URLs inventadas y reserva de tarifa fija.
- Diseño, tipografía Schibsted Grotesk y hoja global `src/app/globals.css` intactos.

## Sin implementar / límites reales

- La clave API aún no está configurada; por tanto **no se han podido ejecutar búsquedas reales con OpenAI**.
- Las fuentes con login, muro de pago o bloqueo anti-bots pueden no estar disponibles para la herramienta web.
- La procedencia de la URL se verifica en la respuesta del buscador; el contenido de cada afirmación todavía necesita comprobación humana para precisión editorial.
- Faltan un reporte de errores para cualquier integrante, eliminación/edición de enlaces, anotaciones avanzadas de letras y un grafo de influencias interactivo.
- Sin dependencias completas en el entorno no se pudo ejecutar `tsc`, Vitest y el build de Next de forma fiable. La sintaxis se verificó con el compilador TypeScript y se probó el flujo de web con respuesta simulada.
- No se ejecutaron migraciones ni se conectó a Supabase de producción.

Guía completa: `docs/INVESTIGACION_MUSICAL_2026-10-19.md`.
