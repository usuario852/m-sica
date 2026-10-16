# musica: primer ciclo real

**Una frase.** Un miembro del club puede elegir, reseñar y revelar el álbum de la semana desde su celular, iPhone o Android, para que los cuatro amigos hagan su primer ciclo real con la app el lunes 2026-10-19.
**Propietario.** El propietario del club
**Fecha.** 2026-10-16
**Estado.** DRAFT
**Ruta.** `docs/spec-ciclo-real.md`

Este es el primero de tres documentos. Los otros dos esperan a este: `docs/spec-importador.md` y `docs/spec-ia.md`.

---

## 1. Para quién

**Rol.** Miembro del club de escucha (4 personas, una es el propietario, que además autoriza la revelación).
**Cuántos.** 4 el día uno, 1 grupo.
**Dónde están.** En el celular, en casa o en la calle. Se estima 60% en Android y 40% en iPhone (dato del propietario).
**Qué ya tienen.** WhatsApp, donde sigue la conversación principal del club. Una cuenta de YouTube Music para escuchar.

## 2. Hoy, sin esto

El club se organiza por WhatsApp: alguien dice el álbum, cada uno lo escucha y manda su opinión al chat, y las opiniones se ven según van llegando, así que se influyen entre sí. No hay archivo ordenado ni notas comparables.

## 3. Debe hacer

1. Iniciar sesión con usuario y contraseña desde iPhone y desde Android.
2. Elegir el álbum de la semana pegando un enlace de YouTube Music.
3. Escribir una reseña privada con nota entera de 1 a 10.
4. Revelar las cuatro reseñas a la vez, solo cuando el propietario lo autoriza, con la secuencia Four Perspectives.
5. Consultar el archivo de álbumes revelados.
6. Instalarse en la pantalla de inicio como app (PWA) en iPhone y en Android.
7. Avisar por Web Push cuando se revela un ciclo o falta una reseña.
8. Verse con la dirección visual que el propietario elija entre las propuestas.
9. Estar en línea en una URL pública con HTTPS, con datos guardados en Supabase.

## 4. No-objetivos

- No hay versión de escritorio en esta etapa. El propietario la recortó primero. Se ve mal en pantalla ancha y eso es aceptado.
- No hay importador de WhatsApp. Vive en `docs/spec-importador.md`.
- No hay funciones de IA (resumen, chat, recomendaciones). Viven en `docs/spec-ia.md`. La pantalla de IA sigue diciendo que no están construidas.
- No hay app nativa en App Store ni Play Store. Es una PWA.
- No hay dominio propio de pago. La URL es la del proveedor de hosting.
- No entra gente fuera de los 4. Los nuevos miembros pasan por código de invitación con aprobación del propietario, como ya está.

## 5. Decisiones asumidas

- `ASSUMED 2026-10-16` "Tenemos 3 días" significa que el lunes 2026-10-19 a las 22:00 (Lima) la app está en línea y los 4 pueden entrar. Descarta usar ese plazo para IA o importador.
- `ASSUMED 2026-10-16` La dirección visual se aplica solo después de que el propietario elija una de las propuestas. Descarta empezar a reescribir pantallas antes de esa elección.
- `ASSUMED 2026-10-16` Los avisos Web Push en iPhone solo se prometen con la app instalada en la pantalla de inicio (iOS 16.4 o superior). Sin instalar, el aviso vive dentro de la app y en WhatsApp a mano. Descarta prometer push en Safari sin instalar.

## 6. Preguntas abiertas

1. ¿Qué teléfono y sistema tiene cada uno de los 4? Pregunta a: propietario. Espera: la lista de dispositivos de prueba de AC-5, AC-10 y AC-12.
2. ¿Existen ya cuentas gratuitas en Vercel y en Supabase a nombre del propietario? Pregunta a: propietario. Espera: AC-14 a AC-17. `BLOCKED` para el despliegue; no bloquea el diseño.
3. ¿Se queda el nombre "musica" o cambia? Pregunta a: propietario. Espera: nombre del manifiesto, del ícono y del texto de los avisos.
4. ¿Cuál de las propuestas visuales? Pregunta a: propietario. Espera: AC-4 a AC-8.

## 7. Restricciones

**Fecha límite.** 2026-10-19, 22:00 Lima, porque es el primer ciclo real con los 4 amigos.
**Debe usar.** Next.js 16, PostgreSQL (Supabase en producción), Vercel o equivalente gratuito. Las claves solo en variables de entorno del servidor; nunca se piden por chat.
**No debe tocar.** Las reglas de privacidad ya probadas: nadie, ni el propietario, lee reseñas ajenas antes de revelar; la autorización se comprueba siempre en el servidor.
**Presupuesto.** USD 10 al mes en total, entre hosting, base de datos e IA. En esta etapa el objetivo es USD 0.
**Personas.** Claude construye y verifica en la nube; el propietario crea las cuentas de hosting, pega las variables de entorno y prueba en sus teléfonos.
**Legal o política.** Ninguna indicada.

## 8. Fallos y estados vacíos

| Situación | Lo que ve el usuario |
| --- | --- |
| Aún no hay álbumes revelados | "Aún no hay álbumes revelados" en el Archivo |
| Cargando | La estructura de la pantalla con sus textos fijos; ninguna pantalla en blanco |
| Sin red con la app instalada | La página `public/offline.html`: "No se puede cargar la app ahora. Tus reseñas enviadas están guardadas en el servidor; vuelve a intentarlo cuando tengas red." |
| Entrada rechazada | El mensaje de error sobre el formulario, con el texto del servidor y el campo conservado |
| Sin permiso | "No tienes permiso para hacer esto." |
| Avisos no disponibles en iPhone sin instalar | En Ajustes: "Para recibir avisos en iPhone, añade musica a la pantalla de inicio." |

## 9. Criterios de aceptación

| # | Criterio | Dónde se comprueba | Pasa |
| --- | --- | --- | --- |
| AC-1 | `npm test` termina con 0 fallos y `scripts/run-e2e.sh` termina con código 0 y 0 fugas de reseñas ajenas antes de revelar | Terminal | [ ] |
| AC-2 | Tres clics simultáneos en "Revelar" crean exactamente 1 evento de revelación | `tests/reveal.test.ts` | [ ] |
| AC-3 | Un enlace de YouTube Music que no es un álbum no se guarda hasta que el propietario pulsa un botón de confirmación | Pantalla "Elegir álbum" | [ ] |
| AC-4 | Todas las rutas de `/g/[slug]/` (inicio, elegir, reseña, revelación, archivo, ficha, miembros, estadísticas, IA) usan la misma familia tipográfica y los mismos tokens de color de la dirección elegida | Script de Playwright que lee `font-family` y variables CSS en cada ruta | [ ] |
| AC-5 | A 360×800 y a 390×844 ninguna ruta de AC-4 se desplaza en horizontal, y todo control táctil mide al menos 44×44 px | Script de Playwright en las 9 rutas | [ ] |
| AC-6 | El texto tiene contraste de 4.5:1 o más sobre su fondo en las 8 portadas de demostración | Test de contraste en `tests/utils.test.ts` | [ ] |
| AC-7 | Four Perspectives recorre 7 escenas, tiene "Atrás" y "Repetir", y con `prefers-reduced-motion: reduce` no mueve nada de lugar | Pantalla de revelación, emulando la preferencia | [ ] |
| AC-8 | Lighthouse con perfil móvil de 4G lenta da LCP de 2.5 s o menos en la pantalla de inicio del grupo | Informe de Lighthouse sobre la URL pública | [ ] |
| AC-9 | Chrome en Android ofrece "Instalar app" y Lighthouse marca la PWA como instalable | Chrome Android y informe de Lighthouse | [ ] |
| AC-10 | En iPhone con iOS 16.4 o superior, la app añadida a la pantalla de inicio abre sin barra de Safari | iPhone real | [ ] |
| AC-11 | Tras activar los avisos en Ajustes, un Android recibe una notificación en 60 s o menos cuando el propietario revela un ciclo | Android real | [ ] |
| AC-12 | Lo mismo que AC-11 en iPhone con la app instalada | iPhone real | [ ] |
| AC-13 | El texto de la notificación no contiene notas ni palabras de ninguna reseña; solo el nombre del álbum y que fue revelado | Notificación recibida en AC-11 | [ ] |
| AC-14 | Al desactivar los avisos, la fila de la suscripción desaparece de la base de datos | Tabla de suscripciones en Supabase | [ ] |
| AC-15 | `https://<url pública>/login` responde 200 con certificado HTTPS válido y la base es la de Supabase | Navegador y panel de Supabase | [ ] |
| AC-16 | Buscar cada variable secreta en `.next/static` devuelve 0 coincidencias | `grep` sobre el build | [ ] |
| AC-17 | El panel de Vercel y el de Supabase muestran USD 0 de cargo recurrente | Paneles de facturación | [ ] |
| AC-18 | Un ciclo de ensayo completo (elegir, 4 reseñas, revelar) se hace en producción con las 4 cuentas reales y después se borra | Producción | [ ] |
| AC-19 | La pantalla de IA contiene el texto "todavía no están construidas" y ninguna ruta ofrece subir un ZIP | `/g/[slug]/ai` y menú | [ ] |

## 10. Datos y escala

**Fuente.** Lo escriben los 4 miembros. Los metadatos de álbum vienen de MusicBrainz y Cover Art Archive, aún sin probar contra la API real.
**Frescura.** La revelación debe verse al instante para los 4 una vez autorizada.
**Día uno.** 4 usuarios, 1 grupo, 1 ciclo.
**En un año.** Unos 52 ciclos, unas 208 reseñas.
**Datos personales.** Nombre de usuario, contraseña con hash Argon2id, reseñas, suscripciones push.

## 11. Lista de recortes

1. Pulido de Estadísticas y Miembros: se quedan con el aspecto actual.
2. Web Push en iPhone: queda el aviso dentro de la app y el aviso manual por WhatsApp.
3. Web Push en Android.

Nunca se recortan: despliegue, privacidad antes de la revelación, instalación como PWA.

## 12. Registro de cambios

| Fecha | Petición | Veredicto | Costo |
| --- | --- | --- | --- |
| 2026-10-16 | Importador de WhatsApp en estos 3 días | NEXT, spec propia | Sin costo aquí; espera el ZIP real |
| 2026-10-16 | Funciones de IA en estos 3 días | NEXT, spec propia | Sin costo aquí; espera proveedor y clave |

## 13. Firmas

Nada que no esté en este documento entra en esta entrega.

- Propietario, pendiente
