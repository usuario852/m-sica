> **Superado:** el estado vigente y verificado está en `docs/ESTADO_VERIFICADO_2026-10-22.md`.

> **Aviso de vigencia:** este documento es una fotografía histórica del 2026-10-16 y algunas líneas de su tabla quedaron desactualizadas tras las fases de Oído, importador y Wrapped. Para el estado vigente, pruebas ejecutadas y pendientes de producción, consultar [`QA_RELEASE_STATUS.md`](QA_RELEASE_STATUS.md). No usar esta tabla histórica como criterio de liberación.

# Estado real (2026-10-16) — qué está probado y qué no

Leyenda: ✅ construido y verificado · 🟡 construido, verificación parcial · ⬜ no construido

| Área | Estado | Evidencia / límite |
|---|---|---|
| Cuenta usuario+contraseña (Argon2id), sesión HttpOnly, límite de intentos | ✅ | `tests/auth.test.ts` |
| Código de recuperación del propietario (un uso, 30 min, sin suplantar) | ✅ | `tests/auth.test.ts` |
| Grupos, invitación reutilizable con aprobación, rotación, transferir propietario | ✅ | `tests/*`, e2e |
| Ciclo semanal (sáb 22:00 Lima), un ciclo abierto por grupo, turno rotativo | ✅ | `tests/reveal.test.ts`, `tests/utils.test.ts` |
| Reseña: nota entera 1–10, texto y escucha obligatorios, borrador, edición hasta revelar, historial | ✅ | tests |
| Privacidad pre-revelación (ni el propietario lee), filtrado en servidor | ✅ | tests + e2e inspeccionando 60 respuestas HTTP |
| Revelación solo propietario, idempotente, concurrente, excepción con aviso y auditoría | ✅ | tests (3 clics simultáneos → 1 evento) |
| Post-revelación: bloqueo, reevaluación aparte, reacciones, comentarios | ✅ | tests/e2e (reacciones y comentarios: solo pruebas de dominio parciales) |
| Four Perspectives (manual, autoavance opcional, atrás, repetir, compartir, sin IA) | 🟡 | e2e en Chromium móvil/escritorio; compartir (Web Share) y lector de pantalla **no** probados en dispositivos |
| Color adaptable a la portada con contraste AA | ✅ | tests de contraste (10 combinaciones) + capturas |
| Archivo, filtros, ranking, estadísticas, afinidad heurística etiquetada | ✅ | tests + capturas |
| Ficha de álbum, validación de enlaces YouTube Music, QR local | 🟡 | validación probada; el QR no se vio en e2e (los datos demo no traen enlace) |
| MusicBrainz / Cover Art Archive | 🟡 | código escrito (cola 1 req/s, caché, heurística de edición); **no probado contra la API real** (red del entorno bloqueada) |
| Presupuesto de IA (reserva atómica, tope diario, corte mensual) | ✅ | `tests/budget.test.ts` |
| Funciones de IA (resumen, chat con memoria, recomendaciones 65/35) | ⬜ | la pantalla IA lo dice con claridad; no hay llamadas al proveedor |
| Importador ZIP de WhatsApp | ⬜ | pendiente (cuando tengas el ZIP real) |
| Notificaciones | 🟡 | solo dentro de la app; Web Push no construido |
| PWA instalable | 🟡 | manifiesto, iconos y service worker mínimo; instalación no verificada en iPhone/Android |
| Respaldo | 🟡 | exportación JSON del propietario; restauración **no** construida ni probada |
| Despliegue (Vercel + Supabase) | ⬜ | no desplegado; la ruta PostgreSQL (`postgres.js`) no se ejecutó contra Supabase real |
| Permisos a nivel de base de datos (RLS) | ⬜ | la autorización es solo de servidor (con pruebas); RLS queda como defensa adicional |
| Pruebas en Android/iPhone reales, accesibilidad con lector, rendimiento 3G | ⬜ | requieren dispositivos |
| Fase B/C: dirección visual D2 + ideas de D3 aplicada a Inicio, Archivo, navegación y revelación | 🟡 | e2e 28/28 en Chromium (390×844 y 360×800, sin scroll horizontal, objetivos ≥ 44 px); Ficha, Reseña, Miembros, Estadísticas, IA y Ajustes solo heredan los colores y la letra; sin pruebas en Android/iPhone reales |

## Supuestos que tomé (cámbialos si no te sirven)
- Los pendientes de entrega solo los ve el propietario con nombre; los demás ven conteos.
- El siguiente ciclo empieza al revelar; su objetivo es el primer sábado 22:00 con al menos 3 días de margen.
- Un miembro nuevo cuenta para el 4/4 del ciclo en curso (decisión tuya).
- Zona horaria fija America/Lima; otras zonas con horario de verano no están soportadas.


## Actualización de estabilización HTTP (20/10/2026)

- El endpoint `/api/import` limita el cuerpo recibido en streaming a 9,5 MB y el texto del chat a 3.000.000 caracteres antes de generar el borrador.
- Rechaza JSON malformado y UTF-8 inválido; valida tipo y longitud de `slug`.
- Se añadió `tests/readJsonLimited.test.ts` y verificador estático `scripts/check-import-route.mjs`.
- Se agregó CI en `.github/workflows/ci.yml` para instalación limpia, typegen de Next.js, typecheck, Vitest, chequeos estáticos y build sobre PostgreSQL de CI.
- La suite completa sigue pendiente porque `npm ci` no pudo descargar dependencias debido a `EAI_AGAIN` del registro npm.
