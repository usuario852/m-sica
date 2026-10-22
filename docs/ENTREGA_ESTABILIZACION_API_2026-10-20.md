# Entrega — estabilización de APIs (20 de octubre de 2026)

## Cambios

- Nuevo lector común `readRequestBytesLimited`, que cuenta bytes conforme llegan y cancela al superar el máximo. `readJsonLimited` reutiliza el lector y convierte UTF-8/JSON inválido en un error de cuerpo inválido.
- El endpoint de subida de portadas lee el multipart en streaming hasta 5 MB + 70 KB antes de invocar `formData()`. Al recrear la Request elimina headers de longitud/transferencia/codificación que ya no describen el cuerpo reconstruido.
- La subida de portada intenta compensar borrando el objeto de Supabase Storage si el objeto ya se guardó pero falla la transacción PostgreSQL.
- Límites de JSON específicos: polish (32 KB y texto de 8.000 caracteres), quote (24 KB y texto de 8.000), autoguardado (32 KB), push (16 KB), reveal-seen (8 KB).
- Los endpoints POST/DELETE push y las rutas POST de Oído rechazan un `Origin` externo cuando el navegador lo envía.
- La suscripción Web Push valida proveedores conocidos (FCM, Mozilla, Apple, Windows) y patrones de URL. Se rechazan URLs arbitrarias, credenciales URL, puertos no estándar y rutas FCM/Mozilla que no correspondan al endpoint esperado.
- Se añadieron `tests/pushEndpoint.test.ts`, casos de lectura multipart en `tests/readJsonLimited.test.ts` y `scripts/check-api-hardening.mjs`.

## Verificaciones ejecutadas

- 41 verificaciones estáticas combinadas en seis scripts: PASS.
- 17 casos de runtime aislado para límite de cuerpo, parseo JSON/multipart y allowlist de Web Push: PASS.
- TypeScript global en modo estricto para `readJsonLimited.ts` y `pushEndpoint.ts`: PASS.
- Transpilación sintáctica TypeScript/TSX en `src`, `tests` y `scripts`: 151 archivos, cero diagnósticos.
- ZIP final validado con `unzip -t`: PASS; raíz única; sin `node_modules`, `.next`, `.data`, `.git` ni secretos `.env`.

## No comprobado

- `npm ci` / `npm test` / `npm run typecheck` / `npm run build`: no completados. En la última prueba npm encontró `EAI_AGAIN` al descargar paquetes de `registry.npmjs.org` y acabó con `Exit handler never called`.
- No se ha conectado esta versión a Supabase, ejecutado transacciones reales ni probado en Android/iPhone físicos.

## Siguiente condición de salida

El pipeline `.github/workflows/ci.yml` realiza instalación limpia, typegen, typecheck, Vitest, verificadores estáticos y build con PostgreSQL. Requerimos ese pipeline verde y una prueba E2E en staging antes de considerar una versión apta para producción.
