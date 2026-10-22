# Música: investigación editorial de Oído (fase implementada, 19-10-2026)

## Qué se entrega

La ficha conserva su diseño, Schibsted Grotesk, animaciones y CSS existentes. Añade una investigación web posterior a la revelación, agrupada en dos etapas, con enlaces consultables y aporte de fuentes por el propietario. **No se han desplegado cambios en Supabase real, no se han introducido llaves y no se han enviado chats a terceros.**

### Flujo implementado

1. Si el disco está en escucha, se presenta la ficha sin crítica externa, notas de terceros ni reseñas del club. La generación crítica queda bloqueada también en la lógica del servidor.
2. Después del Wrapped, `album/[albumId]/page.tsx` inicia una consulta web diferida (`researchAlbum`), solo una vez para cada versión de investigación. Se guarda en `ai_outputs` con la clave `research1:<albumId>`.
3. Oído puede buscar en fuentes de varios idiomas, webs oficiales de bandas y sellos, Bandcamp, entrevistas, prensa local y medios más grandes. No se fuerza a que exista una reseña en Pitchfork o Metacritic.
4. La respuesta web se valida contra la lista de enlaces reportados por la herramienta de búsqueda. Una URL generada por la IA que **no** conste entre ellos no puede justificar un hallazgo.
5. La redacción posterior (`albumStory`) combina esas evidencias con Wikipedia, Wikidata y Discogs. Un artículo general del artista no basta para justificar hechos del álbum.
6. Cada hallazgo de la nueva sección *Investigación y crítica musical* muestra un enlace a su fuente. Las fuentes sugeridas manualmente que la búsqueda no haya utilizado aparecen como **sin verificar**.
7. El propietario puede agregar un enlace HTTPS público (hasta ocho por álbum) y ordenar *Buscar nuevas fuentes*. Se invalidan solamente las entradas de IA relacionadas con el álbum, nunca reseñas, notas, ciclos ni las imágenes congeladas del Wrapped.
8. Los resultados se reutilizan entre visitas a la ficha de ese grupo. Se separa la búsqueda y la redacción para evitar llamadas consecutivas demasiado largas.

### Código principal

- `src/lib/ai/research.ts`: búsqueda, caché, conservación de referencias y enlaces aportados por el propietario; validaciones.
- `src/lib/ai/oido.ts`: ficha editorial v5 que usa evidencia web; control de revelación y veto a afirmar hechos de un álbum a partir de la biografía general de la banda.
- `src/app/g/[slug]/album/[albumId]/page.tsx`: dossier visual tras la revelación, enlaces rastreables, formulario de aporte.
- `src/app/actions.ts`: acciones de aporte de enlaces y reinicio controlado.
- `src/lib/ai/budget.ts`: reserva económica que contempla el cargo fijo estimado por herramienta web.
- `tests/research.test.ts`: pruebas de seguridad y trazabilidad (ejecutables cuando Vitest se instale correctamente).

## Cómo funciona para álbumes minoritarios

**Fuentes de identificación:** título exacto, artista y año aproximado; MusicBrainz, Discogs y datos existentes de la app. Para una edición rara, el propietario puede corregir o aportar enlaces.

**Fuentes de investigación (desde OpenAI web search):**

- El sitio del artista o del sello suele contener notas de grabación, músicos, fecha y descripciones originales.
- Bandcamp puede aportar créditos y notas para álbumes independientes. El API oficial de Bandcamp se orienta a cuentas de artistas/sellos y socios, **no es una API pública general para buscar todos los álbumes**. Oído busca páginas públicas accesibles a la búsqueda web, sin descargar sitios automáticamente.
- Prensa en español, inglés y otros idiomas, entrevistas y blogs especializados: pueden ser mejores que agregadores para música peruana, local y experimental.
- Pitchfork, Metacritic, AllMusic, The Quietus, Stereogum y similares: son fuentes candidatas, nunca requisitos.
- Si solo se encuentra una fuente, el dossier queda marcado como evidencia limitada; si no se encuentra ninguna específica del disco, Oído se abstiene.

**Diferencia imprescindible:** que la búsqueda haya incluido un enlace **no garantiza** que cada interpretación de la IA sea correcta. El vínculo hace que el hallazgo pueda contrastarse. El lanzamiento con usuarios reales requiere revisión humana de ejemplos difíciles y mecanismos para reportar errores.

## Claves que puedes añadir al final

| Variable | ¿Necesaria ahora? | Descripción |
|---|---|---|
| `DATABASE_URL` | Solo para conectar un despliegue a los datos de Supabase | Conexión PostgreSQL segura; no compartir en chats. |
| `OPENAI_API_KEY` | Para ejecutar Oído y web search real | Crear en https://platform.openai.com/api-keys y poner en variables privadas del servidor. |
| `AI_MODEL` | Para las fichas y resúmenes, cuando se active la IA | Modelo compatible con respuestas JSON del endpoint Chat Completions. |
| `AI_MODEL_CHAT` | Para web search y preguntas, cuando se active la IA | Modelo compatible con Responses y la herramienta `web_search`. Comprobar modelos disponibles en tu cuenta. |
| `AI_MONTHLY_BUDGET_USD` | Recomendado | 10–15 según presupuesto del propietario. |
| `AI_PRICE_INPUT_PER_M` / `AI_PRICE_OUTPUT_PER_M` | Necesario para presupuesto fiable | Revisar valores vigentes de los modelos elegidos. |
| `AI_WEB_SEARCH_USD_PER_CALL` | Recomendado | Estimado 0.01 USD por búsqueda; revisar https://developers.openai.com/api/docs/pricing. |
| `MB_USER_AGENT` | Recomendado para MusicBrainz | Nombre de la app y contacto válido. |
| `DISCOGS_TOKEN` | Opcional, mejora los créditos e imágenes de Discogs ya integrados | https://www.discogs.com/settings/developers. |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_COVER_BUCKET` | Solo al activar subida de imágenes | Ya descritas en la guía anterior. La service role es secreta. |

No se necesita clave independiente de Pitchfork, Genius o Metacritic para localizar enlaces públicos mediante web search. **Eso no autoriza copiar contenido completo ni garantiza acceso a artículos de pago.** No se ha implementado extracción ni almacenamiento masivo de letras o reseñas.

## Enlaces útiles

- OpenAI web search: https://developers.openai.com/api/docs/guides/tools-web-search
- OpenAI precios: https://developers.openai.com/api/docs/pricing
- MusicBrainz API: https://musicbrainz.org/doc/MusicBrainz_API
- MusicBrainz relaciones: https://musicbrainz.org/doc/Relationships
- Cover Art Archive: https://coverartarchive.org/
- Discogs API: https://www.discogs.com/developers
- Bandcamp API (orientada a cuentas de artistas y sellos): https://bandcamp.com/developer
- Wikidata: https://www.wikidata.org/
- Genius: https://genius.com/ (enlaces y contexto, NO copia indiscriminada de letras)
- Pitchfork: https://pitchfork.com/
- Metacritic Music: https://www.metacritic.com/music/
- The Quietus: https://thequietus.com/
- Rate Your Music: https://rateyourmusic.com/ (referencia y descubrimiento, no scraper automático)

## Qué queda pendiente antes de usarlo en producción

1. Instalar dependencias completas y ejecutar `npm run typecheck`, `npm test` y `npm run build`; este entorno tiene un `node_modules` incompleto.
2. Probar las respuestas reales de la herramienta `web_search`: acceso a páginas, URL de citas, límites y costes con la clave configurada, primero en staging.
3. Confirmar que el plan de hosting admite `after()` y 90 segundos máximos para cada etapa. En hosting con un límite inferior necesitará una cola o trabajo externo persistente.
4. Añadir la posibilidad de reportar un hallazgo incorrecto por parte de cualquier participante y editar/quitar enlaces aportados; por ahora el propietario solo puede sumar fuentes y reiniciar.
5. Hacer investigación de calidad sobre 10 discos (incluidos lanzamientos muy minoritarios y títulos ambiguos), contrastando manualmente las afirmaciones con los artículos originales.
6. Revisar el límite real de presupuesto: la reserva añade un estimado de dos búsquedas, pero la factura final puede diferir si la herramienta hace más llamadas o cambia su tarifa.
7. Revisar permisos, metadatos y backups con una copia no productiva de Supabase antes de actualizar la app desplegada.
8. Probar Android Chrome, Android instalado como PWA, iPhone Safari e iPhone PWA para las nuevas secciones y estados vacíos.

## Checklist de aceptación

- Durante la escucha, nunca se muestra crítica, notas externas, reseñas ocultas ni hallazgos web que sesguen la escucha.
- Después del Wrapped se desbloquea el dossier con fuentes reales y enlaces clicables.
- En un álbum sin Wikipedia, se pueden obtener pruebas del sello, Bandcamp o prensa local si están accesibles.
- Si solo aparece una biografía genérica, no se genera una historia específica del álbum a partir de ella.
- Los enlaces no verificados no se exhiben como respaldo de afirmaciones.
- Aportar URL o reiniciar la investigación no cambia reseñas, puntuaciones ni promedios antiguos.
- Con la clave ausente, la app conserva la navegación y la ficha básica sin llamadas de pago.
