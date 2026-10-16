# Decisiones confirmadas en la sesión de preguntas (2026-10-16)

Complementan 17_DECISION_LOG.md del paquete. Prevalecen sobre los documentos del paquete donde difieran.

## Ciclo y reglas
- Zona horaria: America/Lima (UTC-5, sin horario de verano).
- Ciclo de 7 días exactos: inicia sábado 22:00, fecha objetivo sábado 22:00 siguiente.
- Excepción al 4/4: solo el propietario decide, con aviso visible al grupo y registro en auditoría.
- Tras la revelación: reseñas y notas bloqueadas; se permite una reevaluación aparte sin tocar la original.
- Miembro nuevo a mitad de ciclo: entra ya y la revelación espera su reseña (cambia la regla de participantes congelados).
- Miembro que sale: sus reseñas y notas se conservan con su nombre, salvo que pida borrarlas.
- Interacción posterior: WhatsApp es el canal principal; en la app, reacciones y comentarios opcionales.

## Privacidad
- Antes de revelar, ni el propietario lee texto ni notas ajenas (solo ve quién entregó).
- Invitaciones: código reutilizable con aprobación del propietario por cada solicitud (revocable).

## WhatsApp
- Imágenes del ZIP: ignoradas en V1 (solo texto y enlaces).
- Se conserva solo: álbum, fecha, autor, nota explícita y resumen etiquetado. Sin huellas hash: la deduplicación usa álbum+fecha+autor y las dudas van a revisión manual.
- Reseñas reconstruidas: visibles al grupo, etiquetadas como reconstruidas; el autor puede corregir o retirar.

## Presupuesto, avisos, operación
- USD 10/mes total: IA hasta USD 5 (corte automático), reserva USD 5.
- Avisos: dentro de la app + Web Push opcional.
- Respaldos: exportación semanal descargable por el propietario, con restauración probada.
- Hosting: elegido por Claude; propuesta provisional Next.js en Vercel + Supabase (a verificar con tarifas vigentes).
- Entorno: construcción en la nube, repo Git y guía de despliegue; el usuario conecta sus cuentas.
- Nombre provisional: "musica" (editable en un solo archivo de configuración).
