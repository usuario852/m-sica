# Música — especificación vigente

> **Fuente de verdad del producto.** Si otro documento del repositorio contradice este, manda este.
> Los documentos anteriores son históricos (índice en [`HISTORICO.md`](HISTORICO.md)).
> Última revisión: 2026-11-05 · Cambios: solo con aprobación del propietario, vía pull request.

Cada requisito indica su **estado en el código** al commit `2f0052e`:
✅ implementado y comprobado en el código · 🟡 parcial o por verificar · ⛔ no implementado · ❓ decisión abierta.

## 1. Qué es

Música es un club cultural privado donde un grupo de amigos comparte álbumes, escribe reseñas independientes, descubre las opiniones del grupo y conserva una memoria musical colectiva.

Prioridades, en este orden de importancia para decidir conflictos: **ritual musical, reseñas, revelación y memoria colectiva**.

## 2. Decisiones confirmadas

### Escala y acceso
| Decisión | Estado |
|---|---|
| Empieza con 4 usuarios; puede crecer a 1–5 clubes. | 🟡 El modelo de datos admite varios grupos; no hay límite de número de clubes en código. |
| Máximo 15 integrantes por club. | ✅ `MAX_ACTIVE_GROUP_MEMBERS = 15` (`src/lib/domain/groups.ts`). |
| Clubes privados, solo por invitación. | ✅ Tabla `invitations`; sin registro público. |

### Identidad visual
| Decisión | Estado |
|---|---|
| Conservar la estética y personalidad visual actuales. Solo corregir y pulir. | ✅ Regla permanente (ver `CLAUDE.md`). |

### Ritual y calendario
| Decisión | Estado |
|---|---|
| Calendario configurable por club. | 🟡 Hoy la fecha objetivo se fija por ciclo (`setTarget`); no existe una configuración de calendario a nivel de club. |
| Turnos estrictos de elección. | 🟡 El turno rota según el orden del grupo (`ensureOpenCycle`); el líder puede reordenar. Falta definir y probar qué significa «estricto» en casos límite (ausencias, salidas). |

### Reseñas
| Decisión | Estado |
|---|---|
| Nota de 1 a 10 en pasos de 0,5. | ✅ `parseRating` (`src/lib/domain/reviews.ts`), migración `002_half_points`. |
| Texto obligatorio. | ✅ «La reseña es obligatoria.» al enviar. |
| Editables hasta que una persona autorizada **active efectivamente** la revelación, aunque haya pasado la hora prevista. | ✅ El bloqueo depende de `cycles.status = 'revealed'`, que solo fija `revealCycle` (acción manual). Hoy «persona autorizada» = propietario del club. |
| Tras la revelación, las reseñas originales son inmutables; las reevaluaciones se guardan aparte. | ✅ Error `LOCKED` + tabla `reevaluations`. |

### Revelación
| Decisión | Estado |
|---|---|
| Momento común de inicio; cada integrante avanza por su cuenta. | ✅ `revealCycle` + progreso individual (`016_reveal_progress`, `reveal_views`). |
| La reproducción automática respeta la preferencia del usuario. | ✅ Ajuste «Que la revelación avance sola» (`autoplayReveal`). |
| El promedio final permanece oculto hasta su momento en la revelación. | 🟡 Diseño de `FourPerspectives`; falta una prueba automatizada específica. |

### El Rajao (IA)
| Decisión | Estado |
|---|---|
| Personaje cómico, humor fuerte, contextual y adaptado a cada grupo. | 🟡 Voz única en `src/lib/ai/oido.ts`; sin ajuste por grupo. |
| Puede recuperar historia musical y recuerdos sociales **autorizados**. | 🟡 Usa reseñas reveladas (incluidas las importadas). No existe un registro de qué recuerdos sociales están autorizados. |

### Datos y privacidad
| Decisión | Estado |
|---|---|
| Los integrantes consintieron importar íntegramente el historial de WhatsApp a la app. | ✅ Consentimiento registrado aquí. |
| No incluir publicidad ni vender datos personales. | ✅ No hay publicidad ni integraciones de venta de datos. |

### Costes y plataformas
| Decisión | Estado |
|---|---|
| Infraestructura: US$6–15 al mes. | 🟡 Hoy: Vercel Hobby + Supabase Free (US$0). Cualquier mejora de respaldo cabe en este rango. |
| IA: hasta US$10 al mes adicionales **por club**. | 🟡 El tope del código es global (`AI_MONTHLY_BUDGET_USD`, por defecto 15) y no por club. Gasto registrado en octubre: ≈US$11,4. |
| Plataformas prioritarias: Safari iPhone y Chrome Android. | 🟡 E2E corre en Chromium de escritorio; faltan pruebas en dispositivos reales o emulación WebKit/móvil en CI. |

## 3. Decisiones abiertas (no asumir)

- ❓ **Envío del historial de WhatsApp a proveedores externos de IA.** El consentimiento cubre la importación a la app, no la transmisión a terceros. Hasta que se decida, ningún cambio nuevo debe enviar ese historial a un proveedor externo.
  Nota de evidencia: el registro de uso de IA de producción muestra 14 llamadas del importador (`fn = import`) entre el 17 y el 19 de octubre de 2026, es decir, antes de este documento.
- ❓ Quién, además del propietario, puede activar la revelación.
- ❓ Qué datos concretos cuentan como «recuerdos sociales autorizados» y quién los autoriza.
- ❓ Comportamiento exacto de los turnos estrictos ante ausencias o salidas.
- ❓ Forma del calendario configurable (día fijo, intervalo, excepciones).

Cualquier punto no listado en la sección 2 también es abierto.
