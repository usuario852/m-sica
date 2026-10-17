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
];
