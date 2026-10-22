# Entrega — navegación segura desde notificaciones

## Cambio
`public/sw.js` ahora valida el destino recibido en el payload de una notificación push antes de navegar. La navegación se limita al origen de la propia PWA. Los enlaces externos, URLs con esquema no web, URLs protocol-relative y valores mayores de 2.048 caracteres se reemplazan por `/`.

## Pruebas ejecutadas
- `npm run test:smoke`: PASS, 17 assertions. Evalúa la función usada por el service worker con un origen ficticio y prueba ruta local, URL absoluta del mismo origen, host externo, `//host`, `javascript:` y URL excesiva.
- `npm run test:import-local`: PASS.
- `npm run check:static`: PASS; 18 checks del endurecimiento de APIs, junto con invariantes, integridad, importador, exportación y limpieza del paquete.
- El ZIP final pasa `unzip -t` y `scripts/check-release-hygiene.mjs`.

## Pendiente
Vitest completo, `tsc --noEmit`, `next build`, E2E en navegador y validación de notificaciones en Android/iOS siguen pendientes. El entorno actual tiene dependencias incompletas porque la descarga de npm no fue posible en intentos anteriores; esta entrega no se declara lista para producción.
