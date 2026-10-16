# musica: importador de WhatsApp

**Una frase.** El propietario puede subir el ZIP de WhatsApp del club y aprobar la cronología de álbumes que la app detecta, para que el archivo arranque con el historial real del grupo.
**Propietario.** El propietario del club
**Fecha.** 2026-10-16
**Estado.** DRAFT, sin criterios todavía
**Ruta.** `docs/spec-importador.md`

Se escribe después de `docs/spec-ciclo-real.md`. Espera cosas que solo el propietario tiene.

---

## 1. Para quién
**Rol.** Propietario del club, el único autorizado a importar.
**Cuántos.** 1.

## 3. Debe hacer
1. Aceptar un ZIP de WhatsApp en texto, sin voz ni video.
2. Mostrar una vista previa y pedir el mapeo de cada alias de WhatsApp a una cuenta.
3. Proponer álbumes detectados con nivel confirmado, probable o por revisar, y con la evidencia visible.
4. Guardar la cronología solo después de que el propietario la apruebe.
5. Rotular lo reconstruido como "reconstruido", nunca como cita literal.
6. Borrar el ZIP original y los temporales al terminar o fallar.

## 4. No-objetivos
- No se inventan fechas, notas, autores ni reseñas. Si falta una fecha, se le pregunta al propietario.
- No se procesan mensajes que no sean musicales; no pasan a ninguna memoria.
- No hay voz ni video en esta etapa.
- Las imágenes del ZIP se ignoran, decisión ya tomada por el propietario.

## 6. Preguntas abiertas
1. El ZIP real de WhatsApp. Pregunta a: propietario. Espera: todo el diseño del analizador de formatos y fechas. `BLOCKED`.
2. ¿Android, iPhone o los dos exportaron el chat? El formato de fecha cambia. Pregunta a: propietario. Espera: el analizador.
3. Fecha objetivo. Sin fecha acordada. Pregunta a: propietario.

Criterios de aceptación: no se escriben hasta que exista el ZIP. Un criterio inventado hoy parecería un acuerdo que no existe.
