# CHESS NOW — Database Architecture (PostgreSQL 16)

Track B (backend). Not deployable in the current sandbox — this is the agreed contract for
implementation once a Postgres runtime exists. Every table: `id uuid pk default uuidv7()`,
`created_at timestamptz not null default now()`, `updated_at timestamptz not null default now()`
(trigger-maintained). `citext` for emails/usernames. No soft-delete flags except where stated.

## 1. Identity

```sql
create table users (
  id uuid primary key default uuidv7(),
  email citext not null unique,
  username citext not null unique check (username ~ '^[a-zA-Z0-9_]{3,20}$'),
  password_hash text,                       -- null for OAuth-only accounts
  role text not null default 'user' check (role in ('user','moderator','admin')),
  email_verified_at timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table user_profiles (
  user_id uuid primary key references users(id) on delete cascade,
  display_name text not null,
  avatar_key text,                          -- object-storage key, never a public URL
  country_code char(2),
  bio text check (char_length(bio) <= 500),
  preferences jsonb not null default '{}'::jsonb,  -- board theme, pieces, sound, reduced motion
  updated_at timestamptz not null default now()
);

create table oauth_accounts (
  id uuid primary key default uuidv7(),
  user_id uuid not null references users(id) on delete cascade,
  provider text not null check (provider in ('google')),
  provider_user_id text not null,
  unique (provider, provider_user_id)
);

create table password_reset_tokens (
  id uuid primary key default uuidv7(),
  user_id uuid not null references users(id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  used_at timestamptz
);

create table refresh_tokens (               -- rotating refresh sessions
  id uuid primary key default uuidv7(),
  user_id uuid not null references users(id) on delete cascade,
  token_hash text not null unique,
  family_id uuid not null,                  -- reuse detection: revoke family on replay
  user_agent text,
  expires_at timestamptz not null,
  revoked_at timestamptz
);
create index on refresh_tokens (user_id);
```

## 2. Social

```sql
create table friendships (
  requester_id uuid not null references users(id) on delete cascade,
  addressee_id uuid not null references users(id) on delete cascade,
  status text not null check (status in ('pending','accepted','declined','blocked')),
  check (requester_id <> addressee_id),
  primary key (requester_id, addressee_id)
);
create unique index friendships_pair_idx
  on friendships (least(requester_id, addressee_id), greatest(requester_id, addressee_id));

create table notifications (
  id uuid primary key default uuidv7(),
  user_id uuid not null references users(id) on delete cascade,
  kind text not null,
  payload jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index on notifications (user_id, created_at desc);
```

## 3. Play

```sql
create table games (
  id uuid primary key default uuidv7(),
  mode text not null check (mode in ('engine','private','matchmaking')),
  status text not null default 'active'
    check (status in ('pending','active','finished','aborted')),
  result text check (result in ('white','black','draw')),
  termination text check (termination in
    ('checkmate','stalemate','insufficient_material','threefold','fifty_move',
     'seventyfive_move','resignation','timeout','agreement','abandoned')),
  initial_fen text not null default 'startpos',
  final_fen text,
  engine_level smallint,                    -- 1..6 for vs-engine games
  white_ms_left integer, black_ms_left integer,
  increment_ms integer not null default 0,
  turn_started_at timestamptz,
  started_at timestamptz, ended_at timestamptz,
  created_at timestamptz not null default now()
);
create index on games (status, created_at desc);

create table game_participants (
  game_id uuid not null references games(id) on delete cascade,
  user_id uuid references users(id) on delete set null,   -- null = stockfish seat
  color char(1) not null check (color in ('w','b')),
  rating_before integer, rating_after integer,
  rating_delta integer,
  primary key (game_id, color),
  unique (game_id, user_id)
);

create table game_moves (
  id uuid primary key default uuidv7(),
  game_id uuid not null references games(id) on delete cascade,
  ply integer not null check (ply > 0),
  client_move_id uuid not null,             -- idempotency token from the client
  color char(1) not null check (color in ('w','b')),
  uci text not null,                        -- e2e4, e7e8q
  san text not null,                        -- Nf3, O-O, exd6 e.p. semantics in SAN only
  fen_after text not null,
  clock_ms integer,                         -- mover's remaining time, server-computed
  played_at timestamptz not null default now(),
  unique (game_id, ply),
  unique (game_id, client_move_id)          -- database-level duplicate protection
);

create table game_invitations (
  code char(8) primary key,
  game_id uuid not null references games(id) on delete cascade,
  created_by uuid not null references users(id) on delete cascade,
  expires_at timestamptz not null,
  accepted_by uuid references users(id) on delete set null,
  accepted_at timestamptz
);

create table matchmaking_queue (
  user_id uuid primary key references users(id) on delete cascade,
  time_control text not null,
  rating integer not null,
  joined_at timestamptz not null default now()
);
create index on matchmaking_queue (time_control, rating);
```

## 4. Learning

```sql
create table puzzles (
  id uuid primary key default uuidv7(),
  fen text not null,
  side_to_move char(1) not null check (side_to_move in ('w','b')),
  solution_uci text[] not null,             -- mainline only, ply-alternating
  motifs text[] not null default '{}',      -- fork, pin, skewer, hanging, back_rank, mate_in_2…
  mate_in smallint,
  rating integer not null           check (rating between 400 and 3000),
  source text not null,                     -- provenance is mandatory, never invented
  explanation text
);

create table puzzle_attempts (
  id uuid primary key default uuidv7(),
  user_id uuid not null references users(id) on delete cascade,
  puzzle_id uuid not null references puzzles(id) on delete cascade,
  result text not null check (result in ('solved','failed','abandoned')),
  time_ms integer,
  hints_used smallint not null default 0,
  rating_before integer, rating_after integer,
  created_at timestamptz not null default now()
);
create index on puzzle_attempts (user_id, created_at desc);

create table courses (
  id uuid primary key default uuidv7(),
  slug text not null unique,
  title text not null,
  level smallint not null check (level between 1 and 5),
  position smallint not null
);

create table lessons (
  id uuid primary key default uuidv7(),
  course_id uuid not null references courses(id) on delete cascade,
  slug text not null,
  title text not null,
  body_md text not null,
  diagram_fen text,
  exercises jsonb not null default '[]'::jsonb,  -- [{fen, goal, solution, hint}]
  unique (course_id, slug)
);

create table lesson_progress (
  user_id uuid not null references users(id) on delete cascade,
  lesson_id uuid not null references lessons(id) on delete cascade,
  completed_at timestamptz,
  score smallint,
  primary key (user_id, lesson_id)
);
```

## 5. Analysis

```sql
create table game_analyses (
  id uuid primary key default uuidv7(),
  game_id uuid not null references games(id) on delete cascade,
  engine_name text not null, engine_version text not null,
  depth smallint not null,
  accuracy jsonb not null,                  -- {white, black, method:'winprob-logistic-v1'}
  counts jsonb not null,                    -- {blunders, mistakes, inaccuracies, best}
  created_at timestamptz not null default now()
);

create table analysis_variations (
  id uuid primary key default uuidv7(),
  analysis_id uuid not null references game_analyses(id) on delete cascade,
  ply integer not null,
  rank smallint not null,                   -- MultiPV rank 1..n
  score_cp integer, score_mate integer,
  pv_uci text[] not null,
  classification text check (classification in
    ('best','good','inaccuracy','mistake','blunder','book')),
  unique (analysis_id, ply, rank)
);

create table uploaded_positions (
  id uuid primary key default uuidv7(),
  user_id uuid references users(id) on delete set null,
  image_key text,                           -- null when the image was never uploaded (client-only)
  detected_fen text,
  confirmed_fen text,
  side_to_move char(1), castling text, ep_square text,
  confidence jsonb,                         -- per-square confidence, for accuracy auditing
  status text not null default 'pending'
    check (status in ('pending','confirmed','discarded')),
  purge_after timestamptz                   -- 30-day retention for images
);
```

## 6. Progression & competition

```sql
create table chess_ratings (
  user_id uuid not null references users(id) on delete cascade,
  pool text not null check (pool in ('blitz','rapid','classical','puzzle')),
  rating integer not null default 1200,
  deviation numeric(6,2) not null default 350,   -- Glicko-2
  volatility numeric(8,6) not null default 0.06,
  games_played integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, pool)
);

create table achievements (
  id uuid primary key default uuidv7(),
  code text not null unique,
  title text not null,
  description text not null,
  criteria jsonb not null                   -- machine-evaluable criteria, evaluated server-side
);

create table user_achievements (
  user_id uuid not null references users(id) on delete cascade,
  achievement_id uuid not null references achievements(id) on delete cascade,
  unlocked_at timestamptz not null default now(),
  primary key (user_id, achievement_id)
);

create table tournaments (
  id uuid primary key default uuidv7(),
  name text not null,
  format text not null check (format in ('swiss','arena')),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  time_control text not null,
  check (ends_at > starts_at)
);

create table tournament_participants (
  tournament_id uuid not null references tournaments(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  score numeric(5,1) not null default 0,
  joined_at timestamptz not null default now(),
  primary key (tournament_id, user_id)
);
```

## 7. Transaction and integrity rules

1. **Making a move** is one transaction: `SELECT … FOR UPDATE` the game row → verify turn/status →
   `INSERT game_moves` (unique constraints reject duplicates) → update clocks/`turn_started_at` →
   `UPDATE games` if the move ends the game. Optimistic client retries are safe because
   `(game_id, client_move_id)` is unique.
2. **Rating updates** happen only on `status='finished'` transition, inside the same transaction as
   the result write; both participants updated together.
3. **Idempotency:** `Idempotency-Key` header recorded in a `request_keys` table for game creation and
   tournament join.
4. Clocks, results and terminations are **server-derived**; client-reported values are ignored.
5. Retention jobs: purge `uploaded_positions` images after `purge_after`; delete stale
   `matchmaking_queue` rows (>10 min); expire `refresh_tokens`/`password_reset_tokens`;
   anonymise deleted accounts (`users.is_active=false`, hashes cleared, `on delete set null` links).
