-- =============================================================================
-- KRIKBUZZ LIVE — 001_initial_schema.sql
-- Normalized, indexed, constraint-enforced PostgreSQL schema for Supabase.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. PROFILES (references Supabase auth.users)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(trim(name)) BETWEEN 2 AND 60),
  email TEXT NOT NULL UNIQUE,
  avatar_url TEXT,
  role TEXT NOT NULL DEFAULT 'fan' CHECK (role IN ('fan', 'admin')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);

-- Auto-update updated_at
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- Auto-create profile when a new Supabase auth.users row is inserted
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, name, email, role)
  VALUES (
    NEW.id,
    COALESCE(NULLIF(trim(NEW.raw_user_meta_data->>'name'), ''), split_part(NEW.email, '@', 1)),
    NEW.email,
    'fan'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- -----------------------------------------------------------------------------
-- 2. TEAMS & PLAYERS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.teams (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  short_name TEXT NOT NULL CHECK (char_length(short_name) BETWEEN 2 AND 5),
  primary_color TEXT NOT NULL DEFAULT '#FDE047',
  secondary_color TEXT NOT NULL DEFAULT '#0A0A0A',
  logo_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.players (
  id TEXT PRIMARY KEY,
  team_id TEXT NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('batter', 'bowler', 'allrounder', 'keeper')),
  batting_order INTEGER NOT NULL CHECK (batting_order BETWEEN 1 AND 15),
  is_bowler BOOLEAN NOT NULL DEFAULT FALSE,
  avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (team_id, batting_order)
);

CREATE INDEX IF NOT EXISTS idx_players_team_id ON public.players(team_id);

-- -----------------------------------------------------------------------------
-- 3. MATCHES
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.matches (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  venue TEXT NOT NULL DEFAULT 'Krikbuzz Arena',
  format TEXT NOT NULL DEFAULT 'T20 Blitz',
  status TEXT NOT NULL DEFAULT 'upcoming' CHECK (status IN ('upcoming', 'live', 'completed')),
  team_a_id TEXT NOT NULL REFERENCES public.teams(id),
  team_b_id TEXT NOT NULL REFERENCES public.teams(id),
  current_innings_id UUID,
  current_cycle INTEGER NOT NULL DEFAULT 1 CHECK (current_cycle >= 1),
  max_overs INTEGER NOT NULL DEFAULT 6 CHECK (max_overs BETWEEN 1 AND 50),
  last_seq INTEGER NOT NULL DEFAULT 0 CHECK (last_seq >= 0),
  result_text TEXT,
  sim_owner_id TEXT,
  sim_lease_expires_at TIMESTAMPTZ,
  sim_running BOOLEAN NOT NULL DEFAULT FALSE,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (team_a_id <> team_b_id)
);

DROP TRIGGER IF EXISTS trg_matches_updated_at ON public.matches;
CREATE TRIGGER trg_matches_updated_at
  BEFORE UPDATE ON public.matches
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE INDEX IF NOT EXISTS idx_matches_status ON public.matches(status);

-- -----------------------------------------------------------------------------
-- 4. INNINGS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.innings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id TEXT NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  cycle INTEGER NOT NULL DEFAULT 1 CHECK (cycle >= 1),
  innings_number INTEGER NOT NULL CHECK (innings_number IN (1, 2)),
  batting_team_id TEXT NOT NULL REFERENCES public.teams(id),
  bowling_team_id TEXT NOT NULL REFERENCES public.teams(id),
  target_runs INTEGER CHECK (target_runs IS NULL OR target_runs > 0),
  status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'live', 'completed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (match_id, cycle, innings_number),
  CHECK (batting_team_id <> bowling_team_id)
);

DROP TRIGGER IF EXISTS trg_innings_updated_at ON public.innings;
CREATE TRIGGER trg_innings_updated_at
  BEFORE UPDATE ON public.innings
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE INDEX IF NOT EXISTS idx_innings_match_cycle ON public.innings(match_id, cycle);

ALTER TABLE public.matches
  DROP CONSTRAINT IF EXISTS fk_matches_current_innings;
ALTER TABLE public.matches
  ADD CONSTRAINT fk_matches_current_innings
  FOREIGN KEY (current_innings_id) REFERENCES public.innings(id) ON DELETE SET NULL;

-- -----------------------------------------------------------------------------
-- 5. BALLS (Immutable event log — authoritative source of truth for scoring)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.balls (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id TEXT NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  innings_id UUID NOT NULL REFERENCES public.innings(id) ON DELETE CASCADE,
  cycle INTEGER NOT NULL CHECK (cycle >= 1),
  innings_number INTEGER NOT NULL CHECK (innings_number IN (1, 2)),
  seq INTEGER NOT NULL CHECK (seq > 0),
  over_number INTEGER NOT NULL CHECK (over_number >= 1),
  ball_number INTEGER NOT NULL CHECK (ball_number >= 1),
  batter_id TEXT NOT NULL REFERENCES public.players(id),
  non_striker_id TEXT NOT NULL REFERENCES public.players(id),
  bowler_id TEXT NOT NULL REFERENCES public.players(id),
  batter_runs INTEGER NOT NULL CHECK (batter_runs BETWEEN 0 AND 7),
  extras INTEGER NOT NULL DEFAULT 0 CHECK (extras >= 0 AND extras <= 7),
  extra_type TEXT CHECK (extra_type IS NULL OR extra_type IN ('wide', 'noball', 'bye', 'legbye')),
  total_runs INTEGER NOT NULL CHECK (total_runs = batter_runs + extras),
  wicket BOOLEAN NOT NULL DEFAULT FALSE,
  wicket_type TEXT CHECK (wicket_type IS NULL OR wicket_type IN ('bowled', 'caught', 'lbw', 'run_out', 'stumped', 'hit_wicket')),
  dismissed_player_id TEXT REFERENCES public.players(id),
  legal_delivery BOOLEAN NOT NULL DEFAULT TRUE,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (match_id, seq),
  UNIQUE (innings_id, over_number, ball_number),
  CHECK (batter_id <> non_striker_id),
  CHECK ((wicket = FALSE AND wicket_type IS NULL AND dismissed_player_id IS NULL)
      OR (wicket = TRUE AND wicket_type IS NOT NULL AND dismissed_player_id IS NOT NULL)),
  CHECK ((extra_type IS NULL AND extras = 0 AND legal_delivery = TRUE)
      OR (extra_type IN ('wide', 'noball') AND extras >= 1 AND legal_delivery = FALSE)
      OR (extra_type IN ('bye', 'legbye') AND extras >= 1 AND batter_runs = 0 AND legal_delivery = TRUE)),
  CHECK (extra_type <> 'wide' OR batter_runs = 0)
);

CREATE INDEX IF NOT EXISTS idx_balls_match_seq ON public.balls(match_id, seq ASC);
CREATE INDEX IF NOT EXISTS idx_balls_match_cycle_seq ON public.balls(match_id, cycle, seq ASC);
CREATE INDEX IF NOT EXISTS idx_balls_innings_over ON public.balls(innings_id, over_number);

-- -----------------------------------------------------------------------------
-- 6. PREDICTIONS & PREDICTION_RESULTS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.predictions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  match_id TEXT NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  innings_id UUID NOT NULL REFERENCES public.innings(id) ON DELETE CASCADE,
  cycle INTEGER NOT NULL CHECK (cycle >= 1),
  innings_number INTEGER NOT NULL CHECK (innings_number IN (1, 2)),
  over_number INTEGER NOT NULL CHECK (over_number >= 1),
  bucket TEXT NOT NULL CHECK (bucket IN ('0-5', '6-10', '11+')),
  points INTEGER NOT NULL DEFAULT 0 CHECK (points IN (0, 3, 10)),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'scored', 'void')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  scored_at TIMESTAMPTZ,
  UNIQUE (user_id, match_id, cycle, innings_number, over_number)
);

CREATE INDEX IF NOT EXISTS idx_predictions_lookup ON public.predictions(match_id, cycle, innings_number, over_number, status);
CREATE INDEX IF NOT EXISTS idx_predictions_user ON public.predictions(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.prediction_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  prediction_id UUID NOT NULL UNIQUE REFERENCES public.predictions(id) ON DELETE CASCADE,
  match_id TEXT NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  innings_id UUID NOT NULL REFERENCES public.innings(id) ON DELETE CASCADE,
  actual_runs INTEGER NOT NULL CHECK (actual_runs >= 0),
  actual_bucket TEXT NOT NULL CHECK (actual_bucket IN ('0-5', '6-10', '11+')),
  outcome TEXT NOT NULL CHECK (outcome IN ('exact', 'adjacent', 'miss')),
  points_awarded INTEGER NOT NULL CHECK (points_awarded IN (0, 3, 10)),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_prediction_results_match ON public.prediction_results(match_id);

-- -----------------------------------------------------------------------------
-- 7. CHAT MESSAGES
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.chat_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id TEXT NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  text TEXT NOT NULL CHECK (char_length(text) BETWEEN 1 AND 400),
  moderation_status TEXT NOT NULL DEFAULT 'approved' CHECK (moderation_status IN ('approved', 'rejected', 'flagged')),
  moderation_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_chat_messages_match_time ON public.chat_messages(match_id, created_at DESC)
  WHERE moderation_status = 'approved';
CREATE INDEX IF NOT EXISTS idx_chat_messages_status ON public.chat_messages(moderation_status);

-- -----------------------------------------------------------------------------
-- 8. AI COMMENTARY (one accepted record per delivery)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_commentary (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ball_id UUID NOT NULL UNIQUE REFERENCES public.balls(id) ON DELETE CASCADE,
  match_id TEXT NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  cycle INTEGER NOT NULL CHECK (cycle >= 1),
  seq INTEGER NOT NULL CHECK (seq > 0),
  commentary TEXT NOT NULL DEFAULT '',
  generation_status TEXT NOT NULL DEFAULT 'pending' CHECK (generation_status IN ('pending', 'generated', 'unavailable')),
  provider TEXT,
  attempts INTEGER NOT NULL DEFAULT 0,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (match_id, seq)
);

DROP TRIGGER IF EXISTS trg_ai_commentary_updated_at ON public.ai_commentary;
CREATE TRIGGER trg_ai_commentary_updated_at
  BEFORE UPDATE ON public.ai_commentary
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE INDEX IF NOT EXISTS idx_ai_commentary_match_seq ON public.ai_commentary(match_id, seq DESC);

-- -----------------------------------------------------------------------------
-- 9. MATCH / INNINGS SUMMARIES
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.match_summaries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id TEXT NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  cycle INTEGER NOT NULL CHECK (cycle >= 1),
  innings_number INTEGER NOT NULL CHECK (innings_number IN (1, 2)),
  batting_team_name TEXT NOT NULL,
  score_text TEXT NOT NULL,
  highlights JSONB NOT NULL DEFAULT '[]'::jsonb,
  top_batter JSONB,
  best_bowler JSONB,
  key_over JSONB,
  summary TEXT NOT NULL,
  provider TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (match_id, cycle, innings_number)
);

CREATE INDEX IF NOT EXISTS idx_match_summaries_lookup ON public.match_summaries(match_id, cycle);

-- -----------------------------------------------------------------------------
-- 10. AUDIT LOGS (security, admin, moderation events)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_time ON public.audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON public.audit_logs(action);
