# Despliegue: GitHub + Supabase + Vercel (planes gratuitos)

Región elegida: **São Paulo** en ambos servicios (la más cercana a Lima).

## 1. GitHub
Crear un repositorio **privado** vacío llamado `musica` (sin README, sin .gitignore).

## 2. Supabase
1. New project → nombre `musica`, región **South America (São Paulo)**, contraseña de base de datos larga (guárdala en tu gestor de contraseñas).
2. Connect → **Transaction pooler** (puerto 6543) → copiar la cadena `postgresql://postgres.<ref>:[YOUR-PASSWORD]@aws-…pooler.supabase.com:6543/postgres`.
3. Reemplazar `[YOUR-PASSWORD]` por la contraseña. Esa cadena es `DATABASE_URL`. No se pega en el chat: solo en Vercel.

## 3. Vercel
1. Add New → Project → importar el repo `musica`.
2. Environment Variables (solo servidor): `DATABASE_URL`, `MB_USER_AGENT` (`musica/0.1 ( tu-correo )`), `NEXT_PUBLIC_APP_NAME=musica`.
3. Deploy. Las migraciones corren solas en el primer arranque.

## 4. Primer uso
Abrir la URL → Crear cuenta → crear el grupo → generar invitación en «Grupo» → compartirla; aprobar a los 3 amigos.

## 5. Pruebas con los 4 celulares
- Android: Chrome → menú → Instalar app.
- iPhone: Safari → Compartir → Añadir a pantalla de inicio (necesario para avisos en iOS ≥ 16.4).

## Oído (IA con ChatGPT)
- Variable en Vercel: `OPENAI_API_KEY` (solo servidor; nunca en el chat ni en el código).
- Opcionales: `AI_MODEL` (por defecto `gpt-4o`), `AI_MONTHLY_BUDGET_USD` (10), `AI_DAILY_USER_CAP_USD` (0.25), `AI_PRICE_INPUT_PER_M` (2.5), `AI_PRICE_OUTPUT_PER_M` (10.0). Revisa las tarifas vigentes en OpenAI y pon también un tope de gasto en tu cuenta de OpenAI.
- Tras crear o cambiar variables: Deployments → ⋯ → Redeploy.

## Supabase Storage: subida de carátulas (versión 19/10/2026)
1. En Supabase Dashboard > Storage > New bucket, crea **`album-covers`** con **Public bucket** activado. Solo se guardarán carátulas; NO subas allí WhatsApp, notas, reseñas ni rostros personales.
2. En Vercel > Settings > Environment Variables (solo servidor), añade `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` y `SUPABASE_COVER_BUCKET=album-covers`. Obtén las credenciales de **tu propio proyecto** Supabase > Project Settings > API. No uses `NEXT_PUBLIC_` para ninguna clave secreta.
3. Despliega en **staging** y abre Ficha del álbum > Cambiar portada > Subir imagen. Prueba JPG/PNG/WebP, límite 5 MB y confirma la URL del storage.
4. La imagen se transforma a JPEG sin EXIF y se renombra con UUID aleatorio. El bucket público implica que cualquier persona que tenga el enlace de la imagen puede verla; la privacidad del grupo, reseñas y WhatsApp sigue siendo independiente.
5. Haz copia de seguridad de PostgreSQL antes de desplegar y conserva los documentos de atribución y licencias de las imágenes. El código puede guardar objetos huérfanos en Storage si la actualización SQL falla posteriormente; configura una tarea periódica de limpieza antes de escalar el producto.

El ZIP descargable no incluye credenciales, mensajes del chat, ni datos reales del proyecto Supabase.
