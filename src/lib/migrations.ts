export const MIGRATIONS: { id: string; sql: string }[] = [
  {
    id: "001_init",
    sql: `
CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username text NOT NULL UNIQUE CHECK (username = lower(username)),
  display_name text NOT NULL CHECK (char_length(display_name) BETWEEN 1 AND 40),
  avatar_color text NOT NULL DEFAULT '#6b7280',
  password_hash text NOT NULL,
  theme text NOT NULL DEFAULT 'dark' CHECK (theme IN ('system','light','dark')),
  autoplay_reveal boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
-- split
CREATE TABLE sessions (
  id text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
-- split
CREATE INDEX sessions_user_idx ON sessions(user_id);
-- split
CREATE TABLE auth_attempts (
  id bigserial PRIMARY KEY,
  key text NOT NULL,
  at timestamptz NOT NULL DEFAULT now()
);
-- split
CREATE INDEX auth_attempts_key_idx ON auth_attempts(key, at);
-- split
CREATE TABLE groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 60),
  tz text NOT NULL DEFAULT 'America/Lima',
  anchor_at timestamptz NOT NULL,
  cycle_days int NOT NULL DEFAULT 7,
  created_at timestamptz NOT NULL DEFAULT now()
);
-- split
CREATE TABLE memberships (
  group_id uuid NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'member' CHECK (role IN ('owner','member')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','active','left')),
  position int NOT NULL DEFAULT 0,
  joined_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (group_id, user_id)
);
-- split
CREATE UNIQUE INDEX one_owner_per_group ON memberships(group_id) WHERE role = 'owner' AND status = 'active';
-- split
CREATE INDEX memberships_user_idx ON memberships(user_id);
-- split
CREATE TABLE invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  code text NOT NULL UNIQUE,
  created_by uuid NOT NULL REFERENCES users(id),
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
-- split
CREATE TABLE password_resets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  group_id uuid NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  token_hash text NOT NULL,
  issued_by uuid NOT NULL REFERENCES users(id),
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
-- split
CREATE TABLE albums (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  title text NOT NULL,
  artist text NOT NULL,
  release_date text,
  country text,
  label text,
  genres text[] NOT NULL DEFAULT '{}',
  cover_url text,
  palette jsonb,
  mbid text,
  edition text,
  tracklist jsonb NOT NULL DEFAULT '[]',
  context text,
  ytm_url text,
  ytm_kind text,
  alt_links jsonb NOT NULL DEFAULT '[]',
  source text NOT NULL DEFAULT 'manual',
  is_fixture boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
-- split
CREATE TABLE cycles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  ordinal int NOT NULL,
  picker_id uuid NOT NULL REFERENCES users(id),
  album_id uuid REFERENCES albums(id),
  status text NOT NULL DEFAULT 'awaiting_album' CHECK (status IN ('awaiting_album','listening','revealed')),
  starts_at timestamptz NOT NULL,
  target_at timestamptz NOT NULL,
  revealed_at timestamptz,
  revealed_by uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (group_id, ordinal)
);
-- split
CREATE UNIQUE INDEX one_open_cycle_per_group ON cycles(group_id) WHERE status <> 'revealed';
-- split
CREATE TABLE listening (
  cycle_id uuid NOT NULL REFERENCES cycles(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  listened boolean NOT NULL DEFAULT false,
  listened_at timestamptz,
  PRIMARY KEY (cycle_id, user_id)
);
-- split
CREATE TABLE reviews (
  cycle_id uuid NOT NULL REFERENCES cycles(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body text NOT NULL DEFAULT '',
  rating int CHECK (rating BETWEEN 1 AND 10),
  quote text,
  submitted_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (cycle_id, user_id),
  CHECK (submitted_at IS NULL OR (rating IS NOT NULL AND char_length(btrim(body)) > 0))
);
-- split
CREATE TABLE review_revisions (
  id bigserial PRIMARY KEY,
  cycle_id uuid NOT NULL,
  user_id uuid NOT NULL,
  body text NOT NULL,
  rating int,
  saved_at timestamptz NOT NULL DEFAULT now()
);
-- split
CREATE TABLE cycle_exceptions (
  cycle_id uuid NOT NULL REFERENCES cycles(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id),
  reason text NOT NULL,
  granted_by uuid NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (cycle_id, user_id)
);
-- split
CREATE TABLE reveal_events (
  cycle_id uuid PRIMARY KEY REFERENCES cycles(id) ON DELETE CASCADE,
  revealed_by uuid NOT NULL REFERENCES users(id),
  revealed_at timestamptz NOT NULL DEFAULT now(),
  voters jsonb NOT NULL,
  abstained jsonb NOT NULL DEFAULT '[]'
);
-- split
CREATE TABLE reevaluations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cycle_id uuid NOT NULL REFERENCES cycles(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rating int NOT NULL CHECK (rating BETWEEN 1 AND 10),
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);
-- split
CREATE TABLE comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cycle_id uuid NOT NULL REFERENCES cycles(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(btrim(body)) BETWEEN 1 AND 1000),
  created_at timestamptz NOT NULL DEFAULT now()
);
-- split
CREATE TABLE reactions (
  cycle_id uuid NOT NULL REFERENCES cycles(id) ON DELETE CASCADE,
  review_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  emoji text NOT NULL CHECK (emoji IN ('🔥','❤️','😮','🤔','👎')),
  PRIMARY KEY (cycle_id, review_user_id, user_id)
);
-- split
CREATE TABLE notifications (
  id bigserial PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  group_id uuid REFERENCES groups(id) ON DELETE CASCADE,
  kind text NOT NULL,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz
);
-- split
CREATE TABLE audit_events (
  id bigserial PRIMARY KEY,
  group_id uuid REFERENCES groups(id) ON DELETE CASCADE,
  actor_id uuid,
  action text NOT NULL,
  detail jsonb NOT NULL DEFAULT '{}',
  at timestamptz NOT NULL DEFAULT now()
);
-- split
CREATE TABLE metadata_cache (
  key text PRIMARY KEY,
  payload jsonb NOT NULL,
  fetched_at timestamptz NOT NULL DEFAULT now()
);
-- split
CREATE TABLE ai_usage (
  id bigserial PRIMARY KEY,
  user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  group_id uuid REFERENCES groups(id) ON DELETE SET NULL,
  fn text NOT NULL,
  model text NOT NULL,
  month text NOT NULL,
  day text NOT NULL,
  reserved_usd numeric(10,6) NOT NULL,
  actual_usd numeric(10,6),
  input_tokens int,
  output_tokens int,
  status text NOT NULL DEFAULT 'reserved' CHECK (status IN ('reserved','done','failed')),
  created_at timestamptz NOT NULL DEFAULT now()
)`,
  },
  {
    id: "002_half_points",
    sql: `
ALTER TABLE reviews ALTER COLUMN rating TYPE real USING rating::real;
-- split
ALTER TABLE reviews ADD CONSTRAINT reviews_half_step CHECK (rating IS NULL OR rating * 2 = round(rating * 2));
-- split
ALTER TABLE review_revisions ALTER COLUMN rating TYPE real USING rating::real;
-- split
ALTER TABLE reevaluations ALTER COLUMN rating TYPE real USING rating::real;
-- split
ALTER TABLE reevaluations ADD CONSTRAINT reevaluations_half_step CHECK (rating * 2 = round(rating * 2))`,
  },
  {
    id: "003_oido",
    sql: `
CREATE TABLE ai_outputs (
  key text PRIMARY KEY,
  group_id uuid REFERENCES groups(id) ON DELETE CASCADE,
  payload jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
-- split
CREATE TABLE ai_chat (
  id bigserial PRIMARY KEY,
  group_id uuid NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('user','assistant')),
  content jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
-- split
CREATE INDEX ai_chat_user_idx ON ai_chat(group_id, user_id, created_at)`,
  },
  {
    id: "004_ficha",
    sql: `
ALTER TABLE albums ADD COLUMN IF NOT EXISTS deezer_id text;
-- split
ALTER TABLE reviews ADD COLUMN IF NOT EXISTS fav_track text`,
  },
  {
    id: "005_top",
    sql: `
ALTER TABLE reviews ADD COLUMN IF NOT EXISTS top jsonb NOT NULL DEFAULT '[]'::jsonb;
-- split
ALTER TABLE reviews ADD COLUMN IF NOT EXISTS late boolean NOT NULL DEFAULT false;
-- split
ALTER TABLE reviews ADD COLUMN IF NOT EXISTS imported boolean NOT NULL DEFAULT false`,
  },
  {
    id: "006_push",
    sql: `
CREATE TABLE IF NOT EXISTS app_kv (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
-- split
CREATE TABLE IF NOT EXISTS push_subs (
  endpoint text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  p256dh text NOT NULL,
  auth text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
-- split
CREATE INDEX IF NOT EXISTS push_subs_user_idx ON push_subs(user_id);
-- split
CREATE TABLE IF NOT EXISTS push_sent (
  cycle_id uuid NOT NULL REFERENCES cycles(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind text NOT NULL,
  sent_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (cycle_id, user_id, kind)
)`,
  },
  {
    id: "007_reveal_views",
    sql: `
CREATE TABLE IF NOT EXISTS reveal_views (
  cycle_id uuid NOT NULL REFERENCES cycles(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  first_opened_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (cycle_id, user_id)
)`,
  },
  {
    id: "008_import_review_changes",
    sql: `
CREATE TABLE IF NOT EXISTS import_review_changes (
  id bigserial PRIMARY KEY,
  group_id uuid NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  cycle_id uuid NOT NULL REFERENCES cycles(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  imported_by uuid NOT NULL REFERENCES users(id),
  old_record jsonb NOT NULL,
  new_record jsonb NOT NULL,
  changed_at timestamptz NOT NULL DEFAULT now()
)`,
  },
  {
    id: "009_reveal_visual_snapshot",
    sql: `
ALTER TABLE reveal_events ADD COLUMN IF NOT EXISTS cover_url text;
-- split
ALTER TABLE reveal_events ADD COLUMN IF NOT EXISTS cover_palette jsonb;
-- split
UPDATE reveal_events e SET cover_url=a.cover_url, cover_palette=a.palette
  FROM cycles c JOIN albums a ON a.id=c.album_id WHERE e.cycle_id=c.id`,
  },
  {
    id: "010_departure_archive",
    sql: `ALTER TABLE memberships ADD COLUMN IF NOT EXISTS left_at timestamptz;
-- split
UPDATE memberships SET left_at=now() WHERE status='left' AND left_at IS NULL`,
  },
  {
    id: "011_membership_periods",
    sql: `CREATE TABLE IF NOT EXISTS membership_periods (
  id bigserial PRIMARY KEY,
  group_id uuid NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  joined_at timestamptz NOT NULL,
  left_at timestamptz,
  CHECK (left_at IS NULL OR left_at >= joined_at)
);
-- split
CREATE INDEX IF NOT EXISTS membership_periods_access_idx ON membership_periods(group_id,user_id,joined_at,left_at);
-- split
CREATE UNIQUE INDEX IF NOT EXISTS membership_periods_one_open_idx ON membership_periods(group_id,user_id) WHERE left_at IS NULL;
-- split
INSERT INTO membership_periods(group_id,user_id,joined_at,left_at)
 SELECT group_id,user_id,COALESCE(joined_at,created_at),
   CASE WHEN status='active' THEN NULL ELSE COALESCE(left_at,now()) END
 FROM memberships WHERE status IN ('active','left')
 AND NOT EXISTS (SELECT 1 FROM membership_periods p WHERE p.group_id=memberships.group_id AND p.user_id=memberships.user_id)`
  },  {
    id: "012_import_evidence_history",
    sql: `CREATE TABLE IF NOT EXISTS import_evidence_history (
  id bigserial PRIMARY KEY,
  group_id uuid NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  cycle_id uuid NOT NULL REFERENCES cycles(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  corrected_by uuid NOT NULL REFERENCES users(id),
  source_message_id bigint NOT NULL,
  source_author text NOT NULL,
  source_at timestamptz,
  source_text text NOT NULL,
  previous_rating numeric(3,1) NOT NULL,
  corrected_rating numeric(3,1) NOT NULL,
  corrected_at timestamptz NOT NULL DEFAULT now(),
  CHECK (corrected_rating BETWEEN 1 AND 10 AND corrected_rating * 2 = trunc(corrected_rating * 2))
);
-- split
CREATE INDEX IF NOT EXISTS import_evidence_history_cycle_idx ON import_evidence_history(group_id,cycle_id,corrected_at)`,
  },
  {
    id: "013_ai_work_queue",
    sql: `CREATE TABLE IF NOT EXISTS ai_work_queue (
  id bigserial PRIMARY KEY,
  job_key text NOT NULL UNIQUE,
  group_id uuid NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  album_id uuid NOT NULL REFERENCES albums(id) ON DELETE CASCADE,
  actor_id uuid NOT NULL REFERENCES users(id),
  kind text NOT NULL CHECK (kind IN ('album_research','album_story')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','running','done','failed')),
  attempts int NOT NULL DEFAULT 0,
  available_at timestamptz NOT NULL DEFAULT now(),
  locked_until timestamptz,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz
);
-- split
CREATE INDEX IF NOT EXISTS ai_work_queue_ready_idx ON ai_work_queue(status,available_at,locked_until)`
  },
  {
    // Lease con token: un worker cuyo lease expiró ya no puede completar ni reprogramar el trabajo de otro.
    // rerun_requested: un evento (corrección, edición, importación) llegó mientras el trabajo corría.
    id: "014_ai_queue_leases",
    sql: `ALTER TABLE ai_work_queue ADD COLUMN IF NOT EXISTS lease_id uuid;
-- split
ALTER TABLE ai_work_queue ADD COLUMN IF NOT EXISTS rerun_requested boolean NOT NULL DEFAULT false;
-- split
ALTER TABLE ai_work_queue ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
-- split
CREATE INDEX IF NOT EXISTS ai_work_queue_errors_idx ON ai_work_queue(updated_at) WHERE last_error IS NOT NULL`,
  },
  {
    // Corrección histórica de una nota mal importada: el texto original nunca cambia; queda auditoría completa.
    id: "015_rating_corrections",
    sql: `CREATE TABLE IF NOT EXISTS rating_corrections (
  id bigserial PRIMARY KEY,
  group_id uuid NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  cycle_id uuid NOT NULL REFERENCES cycles(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  corrected_by uuid NOT NULL REFERENCES users(id),
  source text NOT NULL CHECK (source IN ('owner','whatsapp_evidence','reimport')),
  previous_rating numeric(3,1) NOT NULL,
  corrected_rating numeric(3,1) NOT NULL,
  reason text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (corrected_rating BETWEEN 1 AND 10 AND corrected_rating * 2 = trunc(corrected_rating * 2)),
  CHECK (previous_rating <> corrected_rating),
  CHECK (length(reason) BETWEEN 8 AND 500)
);
-- split
CREATE INDEX IF NOT EXISTS rating_corrections_cycle_idx ON rating_corrections(cycle_id, created_at)`,
  },
  {
    // La revelación pendiente se considera VISTA al llegar al final, no al abrirla; se guarda la escena para reanudar.
    // Las filas previas (marcadas al abrir) se dan por completadas para no volver a mostrar revelaciones antiguas.
    id: "016_reveal_progress",
    sql: `ALTER TABLE reveal_views ADD COLUMN IF NOT EXISTS last_scene int NOT NULL DEFAULT 0;
-- split
ALTER TABLE reveal_views ADD COLUMN IF NOT EXISTS completed_at timestamptz;
-- split
UPDATE reveal_views SET completed_at=first_opened_at WHERE completed_at IS NULL`,
  },
  {
    // La suscripción push pertenece a la SESIÓN que la creó: cerrar sesión la elimina (cambio de cuenta en el mismo móvil).
    id: "017_push_session",
    sql: `ALTER TABLE push_subs ADD COLUMN IF NOT EXISTS session_id text REFERENCES sessions(id) ON DELETE CASCADE;
-- split
CREATE INDEX IF NOT EXISTS push_subs_session_idx ON push_subs(session_id)`,
  },
  {
    // Calendario por club (decisión 2026-11-06): día y hora de revelación por defecto, en hora de Lima.
    // Valor inicial: domingo (0) 22:00. El cierre de cada ciclo se sigue pudiendo ajustar a mano.
    id: "018_club_calendar",
    sql: `ALTER TABLE groups ADD COLUMN IF NOT EXISTS reveal_dow smallint NOT NULL DEFAULT 0 CHECK (reveal_dow BETWEEN 0 AND 6);
-- split
ALTER TABLE groups ADD COLUMN IF NOT EXISTS reveal_time text NOT NULL DEFAULT '22:00' CHECK (reveal_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$')`,
  },
  {
    // Turnos estrictos (decisión 2026-11-06): quien debe elegir tiene un plazo (inicial 72 h desde la revelación anterior);
    // si no elige a tiempo, pierde el turno. pick_since = desde cuándo corre el plazo del turno actual (NULL = starts_at).
    id: "019_pick_deadline",
    sql: `ALTER TABLE groups ADD COLUMN IF NOT EXISTS pick_hours integer NOT NULL DEFAULT 72 CHECK (pick_hours BETWEEN 12 AND 336);
-- split
ALTER TABLE cycles ADD COLUMN IF NOT EXISTS pick_since timestamptz`,
  },

];
