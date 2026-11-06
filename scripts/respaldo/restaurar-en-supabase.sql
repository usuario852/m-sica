-- =============================================================================================
--  Música · Restaurar un respaldo en un proyecto Supabase (NO EJECUTAR sin aprobación expresa)
--  versión 1.1 · 2026-11-06
--
--  Uso previsto: recuperar los DATOS DE LA APLICACIÓN en un proyecto Supabase NUEVO y vacío
--  (o en musica-prueba para un ensayo). Nunca encima de la base de producción en uso.
--  Todo se ejecuta conectado como el usuario postgres del proyecto DESTINO, que será el dueño de lo restaurado.
--
--  Orden:
--    1. PARTE A (antes de restaurar).
--    2. pg_restore con la misma lista filtrada que respaldo-musica.sh (sin CREATE/COMMENT del esquema public)
--       y las opciones --exit-on-error --single-transaction --no-owner --no-privileges.
--       El comando exacto hacia Supabase (por tubería, sin datos descifrados en disco) se preparará y
--       ensayará en musica-prueba cuando se apruebe ese trabajo.
--    3. PARTE B (después de restaurar).
--    4. PARTE C: debe devolver 0 en todas las filas salvo «tablas».
--
--  Permisos que se tratan:
--    · Privilegios por defecto POR ESQUEMA (IN SCHEMA public) para anon y authenticated.
--    · Privilegios por defecto GLOBALES del usuario postgres (sin IN SCHEMA): no se pueden quitar con una
--      instrucción limitada a un esquema. Afectan a los objetos que postgres cree en ESTA base, en cualquier
--      esquema; el proyecto de destino es exclusivo de Música.
--    · EXECUTE para PUBLIC, que PostgreSQL concede de fábrica a toda función nueva (anon lo hereda).
--    · service_role no se toca (es el rol de servidor de Supabase; la app no usa su clave).
--  La comprobación es de permisos EFECTIVOS (has_*_privilege), no de entradas de pg_default_acl.
--
--  Probado el 2026-11-06 en PostgreSQL 16 local que imita un proyecto Supabase nuevo (roles anon,
--  authenticated, service_role y privilegios por defecto globales y por esquema). No probado en Supabase.
-- =============================================================================================


-- ---------------------------------------------------------------- PARTE A · antes de restaurar
BEGIN;

-- A1. El destino debe estar vacío: no se restaura encima de datos existentes.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind IN ('r','S','v','m','p'))
     OR EXISTS (SELECT 1 FROM pg_proc WHERE pronamespace = 'public'::regnamespace) THEN
    RAISE EXCEPTION 'public no está vacío en este proyecto: NO restaures aquí';
  END IF;
END $$;

-- A2. Quitar a anon, authenticated (y a PUBLIC en funciones) los permisos que recibirían los objetos nuevos.
--     Globales (para todos los esquemas de esta base):
ALTER DEFAULT PRIVILEGES FOR ROLE postgres REVOKE ALL ON TABLES    FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres REVOKE ALL ON SEQUENCES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres REVOKE ALL ON FUNCTIONS FROM anon, authenticated, PUBLIC;
--     Por esquema (lo que Supabase añade sobre public):
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON TABLES    FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM anon, authenticated;

-- A3. Prueba de permisos EFECTIVOS: crea una tabla, una secuencia y una función de sonda, mide lo que
--     anon y authenticated podrían hacer con ellas y las deshace. Si algo queda accesible, se detiene.
DO $$
DECLARE malos text;
BEGIN
  BEGIN
    CREATE TABLE public.__sonda_permisos (x int);
    CREATE SEQUENCE public.__sonda_permisos_s;
    CREATE FUNCTION public.__sonda_permisos_f() RETURNS int LANGUAGE sql AS 'SELECT 1';
    SELECT string_agg(r || ':' || o, ', ') INTO malos FROM (
      SELECT r, 'tabla' AS o FROM unnest(ARRAY['anon','authenticated']) r
       WHERE has_table_privilege(r, 'public.__sonda_permisos', 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
      UNION ALL
      SELECT r, 'secuencia' FROM unnest(ARRAY['anon','authenticated']) r
       WHERE has_sequence_privilege(r, 'public.__sonda_permisos_s', 'USAGE,SELECT,UPDATE')
      UNION ALL
      SELECT r, 'función' FROM unnest(ARRAY['anon','authenticated']) r
       WHERE has_function_privilege(r, 'public.__sonda_permisos_f()', 'EXECUTE')) q;
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = '__sonda_deshecha__';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> '__sonda_deshecha__' THEN RAISE; END IF;   -- la sonda queda deshecha
  END;
  IF malos IS NOT NULL THEN
    RAISE EXCEPTION 'los objetos nuevos seguirían accesibles para la API pública (%): NO restaures', malos;
  END IF;
END $$;

COMMIT;


-- ---------------------------------------------------------------- PARTE B · después de restaurar
-- LOCK_PUBLIC_API_SQL de src/lib/db.ts (RLS en todas las tablas; sin permisos para anon/authenticated)
-- más la retirada de EXECUTE a PUBLIC en las funciones de public, que ese bloque no cubre.
DO $lock$
DECLARE t text; r text;
BEGIN
  FOR t IN SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
            WHERE n.nspname='public' AND c.relkind='r' AND NOT c.relrowsecurity LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
  END LOOP;
  FOREACH r IN ARRAY ARRAY['anon','authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname=r) THEN
      EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA public FROM %I', r);
      EXECUTE format('REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM %I', r);
      EXECUTE format('REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM %I', r);
    END IF;
  END LOOP;
END $lock$;
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC;


-- ---------------------------------------------------------------- PARTE C · comprobaciones (solo lectura)
-- Permisos efectivos sobre lo restaurado (incluye lo heredado de PUBLIC). Todo 0 salvo «tablas» (33).
-- Para los objetos futuros, vuelve a ejecutar el bloque A3: debe terminar sin error.
SELECT 'tablas' AS chequeo, count(*) AS valor FROM pg_class WHERE relnamespace='public'::regnamespace AND relkind='r'
UNION ALL
SELECT 'tablas_sin_rls', count(*) FROM pg_class WHERE relnamespace='public'::regnamespace AND relkind='r' AND NOT relrowsecurity
UNION ALL
SELECT 'tablas_accesibles_api', count(*) FROM pg_class c
 WHERE c.relnamespace='public'::regnamespace AND c.relkind IN ('r','v','m','p')
   AND (has_table_privilege('anon', c.oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
     OR has_table_privilege('authenticated', c.oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER'))
UNION ALL
SELECT 'secuencias_accesibles_api', count(*) FROM pg_class c
 WHERE c.relnamespace='public'::regnamespace AND c.relkind='S'
   AND (has_sequence_privilege('anon', c.oid, 'USAGE,SELECT,UPDATE') OR has_sequence_privilege('authenticated', c.oid, 'USAGE,SELECT,UPDATE'))
UNION ALL
SELECT 'funciones_accesibles_api', count(*) FROM pg_proc p
 WHERE p.pronamespace='public'::regnamespace
   AND (has_function_privilege('anon', p.oid, 'EXECUTE') OR has_function_privilege('authenticated', p.oid, 'EXECUTE'));
