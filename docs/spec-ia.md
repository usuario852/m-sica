# musica: funciones de IA

**Una frase.** Un miembro del club puede leer un resumen de cada revelación y pedir recomendaciones con su razón, para decidir qué álbum proponer sin inventar datos.
**Propietario.** El propietario del club
**Fecha.** 2026-10-16
**Estado.** DRAFT, sin criterios todavía
**Ruta.** `docs/spec-ia.md`

Se escribe después de `docs/spec-ciclo-real.md`. Depende en parte de `docs/spec-importador.md` para tener historial.

---

## 3. Debe hacer
1. Resumen estadístico y textual de cada revelación, rotulado como generado y sin presentarse como cita.
2. Recomendaciones con mezcla 65% familiares y 35% exploratorias, con la razón y los datos que la sostienen.
3. Chat con memoria limitada a datos autorizados.
4. Corte automático de la IA antes de pasar el tope de presupuesto.

## 4. No-objetivos
- La IA no inventa citas, fuentes, notas ni reseñas.
- La IA no lee reseñas de otros grupos ni conversaciones que no sean de música.
- Si la IA se corta por presupuesto, todo el núcleo sigue funcionando sin ella.

## 6. Preguntas abiertas
1. ¿Qué proveedor y qué cuenta de facturación? Pregunta a: propietario. Espera: toda llamada real. `BLOCKED`. La clave se pone en una variable de entorno del servidor, nunca en el chat.
2. Tope mensual de IA. Hay propuesta de USD 5 con USD 5 de reserva; falta confirmar contra los precios vigentes. Pregunta a: propietario.
3. Fecha objetivo. Sin fecha acordada.

Criterios de aceptación: no se escriben hasta resolver la pregunta 1.
