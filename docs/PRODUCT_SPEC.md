# Música — especificación vigente

> **Fuente de verdad del producto.** Si otro documento del repositorio contradice este, manda este.
> Los documentos anteriores son históricos (índice en [`HISTORICO.md`](HISTORICO.md)).
> Última revisión: 2026-11-06 · Cambios: solo con aprobación del propietario, vía pull request.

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
| Calendario configurable por club: cada club tiene un día y una hora de revelación por defecto (inicial: **domingo 22:00, hora de Lima**) y el líder puede ajustarlos en un ciclo concreto. *(Decidido el 2026-11-06.)* | 🟡 Hoy la fecha se fija por ciclo (`setTarget`) con sábado 22:00 fijo; falta el valor por defecto del club. |
| Turnos estrictos de elección. Quien debe elegir tiene un plazo (inicial: **72 horas desde la revelación anterior**, configurable por club); si no elige a tiempo, **pierde el turno**, elige el siguiente y vuelve a elegir **al final de la vuelta** (orden normal). *(Decidido el 2026-11-06.)* | 🟡 El turno rota según el orden del grupo (`ensureOpenCycle`); no hay plazo para elegir. |

### Reseñas
| Decisión | Estado |
|---|---|
| Nota de 1 a 10 en pasos de 0,5. | ✅ `parseRating` (`src/lib/domain/reviews.ts`), migración `002_half_points`. |
| Texto obligatorio. | ✅ «La reseña es obligatoria.» al enviar. |
| Editables hasta que una persona autorizada **active efectivamente** la revelación, aunque haya pasado la hora prevista. | ✅ El bloqueo depende de `cycles.status = 'revealed'`, que solo fija `revealCycle` (acción manual). Personas autorizadas: **el propietario del club o quien recomendó el álbum** de ese ciclo *(decidido el 2026-11-06)*; hoy solo el propietario. |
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
| El propietario autoriza enviar a proveedores externos de IA el historial de WhatsApp y las reseñas importadas de él. *(Decidido el 2026-11-06.)* | ✅ Es el comportamiento actual (importador y El Rajao usan OpenAI). |
| No incluir publicidad ni vender datos personales. | ✅ No hay publicidad ni integraciones de venta de datos. |

### Costes y plataformas
| Decisión | Estado |
|---|---|
| Infraestructura: US$6–15 al mes. | 🟡 Hoy: Vercel Hobby + Supabase Free (US$0). Cualquier mejora de respaldo cabe en este rango. |
| IA: hasta US$10 al mes adicionales **por club**. | 🟡 El tope del código es global (`AI_MONTHLY_BUDGET_USD`, por defecto 15) y no por club. Gasto registrado en octubre: ≈US$11,4. |
| Plataformas prioritarias: Safari iPhone y Chrome Android. | 🟡 E2E corre en Chromium de escritorio; faltan pruebas en dispositivos reales o emulación WebKit/móvil en CI. |

## 3. Decisiones abiertas (no asumir)

- ❓ Qué datos concretos cuentan como «recuerdos sociales autorizados» y quién los autoriza.
- ❓ Si quien recomendó el álbum también puede registrar excepciones («revelar sin la reseña de…»); por ahora, solo el propietario.

Cualquier punto no listado en la sección 2 también es abierto.
