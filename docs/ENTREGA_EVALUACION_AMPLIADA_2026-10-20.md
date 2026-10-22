# Musica Lab: evaluacion semantica ampliada

## Cambios

- El banco sintetico crece de 12 a 16 escenarios.
- Las notas de aspectos parciales (produccion, voz, letras) se envian a revision en vez de tratarse como puntuaciones globales.
- Los mensajes con varias notas de aspectos musicales distintos se marcan como inciertos: el analizador de intencion no tiene todavia evidencia a nivel de numero para elegir la nota global.
- Una nota citada o atribuida a otra persona se envia a revision.
- Se conserva la salida anterior para una nota global explicita.

## Resultados locales

- `npm run test:semantic-local`: 16/16 escenarios sinteticos.
- `npm run check:static`: superado.
- `node --experimental-strip-types tests/score-intent-local.mjs`: superado.
- `npm run test:smoke`: 17 aserciones superadas.

## Limitaciones

Estas son pruebas de reglas locales, no una evaluacion de un modelo de lenguaje. La deteccion por expresiones regulares puede producir falsos positivos y falsos negativos. Las notas de un mismo mensaje necesitan asociacion a un fragmento exacto antes de que se pueda elegir automaticamente una nota global. No se han ejecutado Next.js build, Vitest, Supabase ni pruebas fisicas de Android/iPhone.

## Seguridad

No se han modificado migraciones, credenciales ni datos de produccion. No se han modificado los estilos globales ni la tipografia.
