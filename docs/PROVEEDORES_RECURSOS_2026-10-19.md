# Música — recursos, APIs y despliegue con Supabase

Última revisión: 19/10/2026. Proyecto privado con potencial de varios clubes. **Mantener la identidad visual, la tipografía Schibsted Grotesk y el motion actuales.** Este documento es un plan de implementación, no certifica que todas las APIs estén integradas.

## 1. Instalar y crear cuentas (orden de prioridad)

| Prioridad | Programa / plataforma | Uso y enlace |
|---|---|---|
| Imprescindible | **Node.js LTS** | Desarrollo y compilación, https://nodejs.org/en/download |
| Imprescindible | **Visual Studio Code** | Editar el código existente, https://code.visualstudio.com/ |
| Imprescindible | **Git** + repositorio privado en GitHub | Historial del código y reversión, https://git-scm.com/downloads y https://github.com/ |
| Ya utilizas | **Supabase** | PostgreSQL y Storage de portadas, https://supabase.com/dashboard |
| Imprescindible para publicar | **Vercel** | Next.js/PWA, secretos y entornos, https://vercel.com/dashboard |
| Imprescindible para Oído | **OpenAI API** | Clave de servidor y facturación, https://platform.openai.com/api-keys y https://platform.openai.com/usage |
| Útil para QA | **Chrome DevTools** | Depuración Android: chrome://inspect/#devices (en Chrome de escritorio) |
| Útil para QA | **Android Studio** | Emulador para distintos Android, https://developer.android.com/studio |
| Opcional | **Xcode** (solo Mac) | Safari/Web Inspector y simulador iPhone, https://developer.apple.com/xcode/ |
| Opcional | **Figma** | Afinar pantallas sin cambiar el estilo, https://www.figma.com/ |

Para iPhone real: Safari > Compartir > Añadir a pantalla de inicio; push Web depende de la instalación. Android real: probar Chrome y PWA instalada, teclado, notificaciones y animaciones. No hace falta pagar BrowserStack para empezar: prueba en los cuatro móviles del grupo.

## 2. Configuración de Supabase Storage (ya conectada al código)

1. Supabase Dashboard > Storage > **New bucket** > nombre `album-covers`; marca **Public bucket**. *Público solo para carátulas*, jamás para el chat, reseñas, audio personal ni fotografías privadas.
2. Dashboard > Project Settings / API: copia **Project URL** y la **service_role key** a las variables de entorno del **servidor Vercel** `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_COVER_BUCKET=album-covers`. Nunca incluyas esa clave en el ZIP, GitHub, mensajes o variables `NEXT_PUBLIC_`.
3. El PostgreSQL existente se conecta mediante `DATABASE_URL`. No migres tablas a otro proyecto sin copia de seguridad y ensayo en staging.
4. La ficha del álbum ofrece ahora **subir portada desde el teléfono**. Acepta JPG/PNG/WebP de hasta 5 MB, reduce a 1.300 px, convierte a JPEG sin EXIF y actualiza la paleta. No altera los snapshots de Wrapped históricos.
5. El bucket público permite abrir la imagen a cualquier persona con su URL. Al usarlo se aceptan imágenes artísticas públicas, no fotografías identificables de los miembros. Revisa las condiciones de reutilización de cada proveedor de carátulas.
6. Antes de producción: comprueba backup recuperable, migraciones, límites, y limpia imágenes huérfanas en la futura tarea de mantenimiento.

Supabase: https://supabase.com/docs/guides/storage ; https://supabase.com/docs/reference/javascript/file-buckets-upload ; https://supabase.com/docs/guides/storage/serving/image-transformations (transformaciones automáticas pueden requerir plan Pro; el código ya redimensiona con sharp, sin depender de ellas).

## 3. APIs: cuáles integrar, cuándo y qué credenciales pedir

| API | Prioridad | Aplicación en Música | Clave y coste |
|---|---|---|---|
| **MusicBrainz WS/2** | A | Identidad de artista, release-group, fechas, ediciones, créditos y relaciones. | Sin clave para uso no comercial, con User-Agent real y **máximo una petición/s**. https://musicbrainz.org/doc/MusicBrainz_API |
| **Cover Art Archive** | A | Portada original y alternativas ligadas a un MBID. | Sin clave; comprobar 404 e imagen real. https://musicbrainz.org/doc/Cover_Art_Archive/API |
| **Deezer** | A | Catálogo alternativo, carátulas y previews disponibles. | Actualmente en el proyecto; validar condiciones comerciales/reproducción. https://developers.deezer.com/api |
| **Odesli/song.link** | A | Traducir playlist/álbum entre plataformas cuando esté disponible. | Actualmente integrado; comprobar compatibilidad y caché. https://odesli.co/ |
| **OpenAI API** | A | Importador, síntesis verificable, Oído, juegos, investigación editorial. | Requiere API key; configurar gasto USD 10–15 mensual. https://platform.openai.com/ |
| **Wikipedia/Wikidata** | A | Contexto histórico verificable y datos de artistas. | Citar licencia y fuentes, aprovechar integración actual. https://www.wikidata.org/wiki/Wikidata:Data_access |
| **Wikimedia Commons** | B | Retratos de artistas, estudios, instrumentos e imágenes con licencias verificables. | Revisar licencia, autor y atribución de cada archivo. https://commons.wikimedia.org/wiki/Commons:Reusing_content_outside_Wikimedia |
| **Discogs** | B | Discografía, ediciones, sellos, personal y arte alternativo. | Requiere acceso de desarrollador según API y condiciones. https://www.discogs.com/developers |
| **Last.fm** | C | Etiquetas, afinidad de artistas, exploración complementaria. | API key propia; usar como señal, no como prueba histórica de influencia. https://www.last.fm/api |
| **Apple iTunes Search API** | B (opcional) | Corroborar título/edición y enlace de tienda. | Uso del arte promocional sujeto a condiciones; **no** asumir que se puede almacenar/reusar libremente. https://developer.apple.com/library/archive/documentation/AudioVideo/Conceptual/iTuneSearchAPI/ |
| **Spotify Web API** | C, no dependencia crítica | Metadatos/enlaces, si se obtiene acceso compatible. | Desarrollo limitado; acceso ampliado reservado a organizaciones que cumplan requisitos. https://developer.spotify.com/documentation/web-api/concepts/quota-modes |
| **Genius** | C, legal/convencional | Enlaces a anotaciones y significado de canciones. | No copiar letras enteras sin licencia ni suponer que la API autoriza reproducirlas. https://genius.com/ |

**Medios y reseñas**: Pitchfork, Metacritic, AllMusic, Rolling Stone y prensa independiente pueden ser referencias con enlaces, fechas y citas muy breves; no debes construir un scraper de texto completo o notas sin confirmar derechos de uso y permisos. Oído puede producir análisis propios con citas atribuibles y verificables.

## 4. Fuentes de imágenes y qué aportar tú

| Tipo | Qué buscar / aportar | Calidad recomendada | Cuándo mostrar |
|---|---|---|---|
| Carátula original | Edición original en MusicBrainz/Cover Art Archive, Deezer o foto licenciada del sello | 1000 x 1000 px o más, cuadrada, sin marcas de agua | Durante escucha y Wrapped (snapshot al revelar) |
| Alternativas / contraportada | Archivo del sello, fuentes con licencia, imágenes originales del álbum | 1000 px lado largo, anotación de edición, fuente y derechos | Detalle editorial |
| Retrato de banda/artista | Wikimedia Commons con licencia/autor o kit de prensa con autorización | 1200 px lado largo, preferible horizontal/vertical según ficha | Investigación ampliada según pertinencia |
| Fotos de estudio, productores, conciertos | Fotos licenciadas, Commons o autorización del titular | 1400 px lado largo y crédito | Capítulo histórico después de revelación |
| Logotipos de plataformas | Kits de marca oficiales sin alterar sus marcas | SVG oficial / PNG alta resolución | Acceso externo o reproducción |
| Fotos / avatares de integrantes | Solo voluntarios y con consentimiento | 512 x 512 px, evitar EXIF GPS | Perfiles privados, nunca almacenamiento público sin advertencia |
| Imágenes gráficas para juegos | Diseño original de Música o material licenciado | 1080 x 1920 px para stories, exportación PNG/JPG | Wrapped, juegos y compartibles |

**No necesito que me envíes contraseñas ni claves.** Para enriquecer la experiencia hacen falta una muestra real de importación problemática, permisos de cada grupo para sus datos, y autorización de uso de imágenes. Si aportas fotos, incluye origen/autor/licencia cuando lo conozcas. Elige recursos que permitan la reutilización en una app con más grupos, no solo la visualización personal.

## 5. Oído sin superar USD 10–15/mes

- Cachear investigación musical por **MBID** y ciclo revelado. No generar la ficha otra vez cada vez que abres una pestaña.
- Usar extracción determinista para fechas, URLs y puntuaciones; invocar modelo para agrupar reseñas y ambigüedades.
- Priorizar resumen colectivo **después** de revelar. La IA anterior a revelar ve solo datos musicales y opiniones históricas ya reveladas, nunca las notas secretas actuales.
- Limitar contexto de WhatsApp a mensajes elegidos explícitamente, cuotas por usuario y versión caché.
- El modelo por defecto del código es `gpt-4o` y la estimación de precio en `.env.example` es 2.5 USD/M entrada y 10 USD/M salida. Puedes probar `gpt-4o-mini` a 0.15/0.60 USD/M para tareas simples, pero actualiza ambas variables a los precios reales del modelo elegido; no mezcles modelos de distinto precio bajo un mismo contador antes de mejorar el seguimiento por modelo.
- El techo interno del código **no sustituye** alertas y límites de facturación del proveedor, y no incluye necesariamente todos los costes de web search, almacenamiento o red.

Precios/modelos: https://developers.openai.com/api/docs/models/gpt-4o-mini y https://openai.com/api/pricing/ .

## 6. Pruebas y datos reales

- El historial compartido se procesó únicamente en local. **No está incluido en el ZIP** ni se ha enviado a OpenAI, Supabase, Vercel ni otro proveedor desde esta revisión.
- Archivo exportado del iPhone, fechas entre 05/09/2026 y 19/10/2026; 2.693 mensajes reconocidos.
- 395 mensajes entraban automáticamente al filtro musical previo; había **5 posibles notas omitidas**. Se añadieron controles para seleccionarlas y añadir contexto manualmente. Esos cinco son *candidatos*, no evidencia de cinco calificaciones correctas omitidas.
- Se detectaron 12 enlaces directos a listas/álbumes de YouTube Music y 10 enlaces de YouTube Music a canciones individuales. Oído ya recibe una advertencia para no convertir canciones sueltas en álbumes.
- 7 alias distintos aparecen en el archivo, incluidos alias no necesariamente equiparables a los miembros actuales: la app debe permitir mapear/ignorar personas y eventos históricos.
- **No** se ha comprobado que la IA reconstruya correctamente todas las semanas; el documento no contiene reseñas, nombres, enlaces únicos ni citas privadas.
- No subir esta versión a producción sin **backup restaurable, staging, `npm ci`, `npm run typecheck`, `npm test`, `npm run build`, prueba PWA en Android e iPhone, y validación del importador con vista previa.**

## 7. Hoja de ruta que conserva el estilo

1. **Ya implementado aquí:** selección local de mensajes/posibles notas, evitar doble filtrado, detección prudente de notas, marcar enlaces a canciones, portadas manuales en Supabase Storage.
2. **Siguiente fase:** enlace canción→álbum con confianza y fuentes; vista comparativa de cambios por álbum; deduplicación por identificadores MBID/deezer y fechas; rollback integral; revisión de datos históricos por persona.
3. **Después:** ficha editorial con múltiples fuentes y estados antes/después de Wrapped; árbol interactivo de influencias y pruebas de cita; análisis de estilo de reseñas; juegos sociales y memoria opt-in, sin filtrar notas secretas.
4. **Calidad continua:** benchmarks Android 60 fps en gama media, PWA iPhone instalada, pruebas de accesibilidad, control de costes y restauración de datos.
