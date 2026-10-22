# Música · Entrega: atlas musical y archivo conectado

## Qué se incorporó

- **Mapa interactivo de conexiones** en la ficha posterior a la revelación: fuentes asociadas a influencias recibidas, influencias ejercidas, producción, colaboración y afinidad crítica. Al seleccionar un nombre, el usuario ve la explicación y el enlace original. El mapa no aparece si la investigación carece de conexiones con fuentes.
- **Explorador editorial** de hallazgos: filtros por grabación, contexto, influencias, crítica y canciones. No se recopilan citas largas ni letras completas.
- **Discos relacionados del mismo club:** enlaces a álbumes previamente revelados del mismo artista o de los artistas del mapa. Se filtra por `group_id` y `status='revealed'`; nunca se cruzan grupos ni se muestran reseñas ocultas.
- **La investigación web ahora solicita relaciones estructuradas** en la misma llamada de búsqueda, sin otra llamada de IA por cada toque. Valida tipo de vínculo, longitud, deduplicación, nombre y URL frente a las fuentes realmente devueltas por la herramienta web. Mantiene compatibilidad con resultados anteriores sin `connections`.
- **Corrección de autorización:** `researchAlbum` y `albumStory` ya no sirven resultados cacheados antes de verificar membresía y estado de revelación.
- **Corrección de privacidad de presentación:** la ficha no carga una historia editorial almacenada mientras el ciclo actual siga sin revelar, incluso cuando existan fichas de ciclos anteriores.

## Cuándo aparece

Toda la investigación y el mapa permanecen ocultos hasta la revelación. Para fichas que fueron investigadas antes de esta entrega, el propietario puede usar **Buscar nuevas fuentes** para crear conexiones estructuradas. Las búsquedas nuevas se guardan en la tabla `ai_outputs` existente (JSONB). No es necesario añadir migraciones ni servicios nuevos para esta entrega.

## Diseño

No se tocaron `src/app/globals.css`, la fuente Schibsted Grotesk, el sistema de navegación, los efectos de movimiento existentes ni las dependencias. Los dos componentes nuevos utilizan CSS Modules locales, contrastes derivados de los tokens existentes, controles táctiles de al menos 44 píxeles y soporte de movimiento reducido.

## Honestidad editorial

Que una URL figure en la respuesta del buscador **no significa que cada afirmación quede verificada semánticamente**. La aplicación la etiqueta como relación propuesta por Oído y muestra el enlace para revisión humana. No se inventan vínculos cuando faltan fuentes, y una similitud descrita por un crítico se clasifica como `afinidad` en vez de `influencia`.

En futuros pasos se puede añadir un segundo verificador independiente o una revisión del propietario de cada conexión, si el presupuesto lo permite. Esta versión no descarga artículos protegidos ni elude barreras de pago.

## Pruebas efectuadas

- Análisis sintáctico con el compilador global de TypeScript: **125 archivos TS y TSX**, sin errores de análisis.
- Pruebas aisladas ejecutadas con módulos simulados: asociación a fuentes reales de la respuesta, rechazo de enlaces inventados, exclusión de relaciones al mismo artista y autorización previa al acceso a caché: **correctas**.
- Se añadieron casos Vitest para el atlas y los controles de acceso al cache, pero **no pudieron ejecutarse** en este entorno.
- `npm ci` falló al intentar descargar paquetes (`EAI_AGAIN` con `registry.npmjs.org`). Por ello **no se ha ejecutado el build de Next.js ni una comprobación semántica TypeScript completa**, y no se ha probado en móviles reales.

## Despliegue seguro en Supabase

1. Mantén una copia recuperable de la base de producción y prueba los cambios con una base de ensayo.
2. No subas el historial de WhatsApp ni llaves al repositorio. Conserva los secretos en variables de entorno del servidor.
3. Ejecuta `npm ci`, `npm run typecheck`, `npm test` y `npm run build` con internet en tu equipo o CI; después prueba en Android Chrome y Safari/iPhone.
4. Las llaves de OpenAI y Supabase se pueden añadir más tarde. Mientras falte `OPENAI_API_KEY`, el atlas no generará conexiones nuevas y el resto de la ficha seguirá accesible.
5. Valida que las lecturas de discos de otros grupos, de fichas no reveladas y de usuarios no autorizados sean rechazadas.

## Siguientes funcionalidades que aún no están incluidas

- Investigación canción por canción con anotaciones al estilo Genius, respetando derechos de autor.
- Confirmación manual de cada vínculo y contraste adicional de afirmaciones con fuentes independientes.
- Resumen y análisis del estilo de cada reseña con citas originales verificadas.
- Navegación profunda desde cualquier nombre del atlas hacia fichas de artistas externas enriquecidas.
- Pruebas físicas del movimiento y rendimiento en Android de gama media.

No se modificó la base de datos real, no se ejecutaron migraciones en Supabase y no se enviaron chats a APIs.
