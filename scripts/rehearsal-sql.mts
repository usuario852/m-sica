// Genera un ensayo de migraciones que se ejecuta y SIEMPRE se revierte (RAISE EXCEPTION al final).
import { MIGRATIONS } from "../src/lib/migrations.ts";
import { LOCK_PUBLIC_API_SQL } from "../src/lib/db.ts";
const from = process.argv[2]; // última migración aplicada en producción
const pending = MIGRATIONS.slice(MIGRATIONS.findIndex((m) => m.id === from) + 1);
const q = (s: string) => "$mig$" + s + "$mig$";
const stmts = pending.flatMap((m) => [...m.sql.split(/;\s*\n--\s*split\s*\n/).filter((s) => s.trim()).map((s) => `EXECUTE ${q(s)};`), `INSERT INTO schema_migrations (id) VALUES (${q(m.id)});`]);
console.log(`DO $rehearsal$
DECLARE before jsonb; after jsonb; t text; n int; summary jsonb;
BEGIN
  SELECT jsonb_object_agg(c.relname, (xpath('/row/n/text()', query_to_xml(format('SELECT count(*) n FROM public.%I', c.relname), false, true, '')))[1]::text::int)
    INTO before FROM pg_class c JOIN pg_namespace s ON s.oid=c.relnamespace WHERE s.nspname='public' AND c.relkind='r';
${stmts.map((s) => "  " + s).join("\n")}
  EXECUTE ${q(LOCK_PUBLIC_API_SQL)};
  SELECT jsonb_object_agg(k, (xpath('/row/n/text()', query_to_xml(format('SELECT count(*) n FROM public.%I', k), false, true, '')))[1]::text::int)
    INTO after FROM jsonb_object_keys(before) k;
  summary := jsonb_build_object(
    'migraciones', (SELECT count(*) FROM schema_migrations),
    'filas_intactas', before = after,
    'cambios', (SELECT jsonb_object_agg(k, jsonb_build_array(before->k, after->k)) FROM jsonb_object_keys(before) k WHERE before->k <> after->k),
    'periodos', (SELECT count(*) FROM membership_periods),
    'miembros_activos_o_ex', (SELECT count(*) FROM memberships WHERE status IN ('active','left')),
    'revelaciones_pendientes_reabiertas', (SELECT count(*) FROM reveal_views WHERE completed_at IS NULL),
    'ciclos_revelados', (SELECT count(*) FROM cycles WHERE status='revealed'),
    'visibles_por_miembro', (SELECT jsonb_agg(v ORDER BY v) FROM (SELECT (SELECT count(*) FROM cycles c WHERE c.group_id=m.group_id AND c.status='revealed' AND c.revealed_at IS NOT NULL AND (
         c.revealed_at < (SELECT min(p0.joined_at) FROM membership_periods p0 WHERE p0.group_id=c.group_id AND p0.user_id=m.user_id)
         OR EXISTS (SELECT 1 FROM membership_periods mp WHERE mp.group_id=c.group_id AND mp.user_id=m.user_id AND c.revealed_at>=mp.joined_at AND (mp.left_at IS NULL OR c.revealed_at<mp.left_at)))) AS v
       FROM memberships m WHERE m.status='active') x),
    'tablas_sin_rls', (SELECT count(*) FROM pg_class c JOIN pg_namespace s ON s.oid=c.relnamespace WHERE s.nspname='public' AND c.relkind='r' AND NOT c.relrowsecurity),
    'tablas_expuestas', (SELECT count(*) FROM pg_class c JOIN pg_namespace s ON s.oid=c.relnamespace WHERE s.nspname='public' AND c.relkind='r' AND (has_table_privilege('anon', c.oid, 'SELECT') OR has_table_privilege('authenticated', c.oid, 'SELECT')))
  );
  RAISE EXCEPTION 'ENSAYO_REVERTIDO %', summary;
END $rehearsal$;`);
