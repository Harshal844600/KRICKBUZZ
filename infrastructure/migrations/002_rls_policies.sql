-- =============================================================================
-- KRIKBUZZ LIVE — 002_rls_policies.sql
-- Row Level Security + non-recursive SECURITY DEFINER helpers + escalation guard.
-- Note: Server service-role bypasses RLS; server APIs enforce RBAC independently.
-- =============================================================================

-- Non-recursive RLS helper functions (SECURITY DEFINER avoids 42P17 infinite recursion)
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.role = 'admin'
  );
$$;

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.role FROM public.profiles p WHERE p.id = auth.uid() LIMIT 1;
$$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
    GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated, anon, service_role;
    REVOKE ALL ON FUNCTION public.current_user_role() FROM PUBLIC;
    GRANT EXECUTE ON FUNCTION public.current_user_role() TO authenticated, anon, service_role;
  END IF;
END;
$$;

-- Prevent non-admin users from escalating their own role via direct Supabase updates
CREATE OR REPLACE FUNCTION public.prevent_role_self_escalation()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.role IS DISTINCT FROM OLD.role AND auth.role() <> 'service_role' THEN
    IF NOT public.is_admin() THEN
      RAISE EXCEPTION 'Forbidden: cannot modify user role';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_role_escalation ON public.profiles;
CREATE TRIGGER trg_prevent_role_escalation
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.prevent_role_self_escalation();

-- Enable RLS on all public tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.players ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.innings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.balls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.predictions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.prediction_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_commentary ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.match_summaries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- PROFILES: users read/insert/edit own profile (never self-escalate role)
DROP POLICY IF EXISTS profiles_select_own ON public.profiles;
CREATE POLICY profiles_select_own ON public.profiles
  FOR SELECT USING (auth.uid() = id OR public.is_admin());

DROP POLICY IF EXISTS profiles_insert_own ON public.profiles;
CREATE POLICY profiles_insert_own ON public.profiles
  FOR INSERT WITH CHECK (auth.uid() = id AND role = 'fan');

DROP POLICY IF EXISTS profiles_update_own ON public.profiles;
CREATE POLICY profiles_update_own ON public.profiles
  FOR UPDATE USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id AND role = public.current_user_role());

-- PUBLIC READ CATALOG: teams, players, matches, innings, balls, commentary, summaries
DROP POLICY IF EXISTS teams_public_read ON public.teams;
CREATE POLICY teams_public_read ON public.teams FOR SELECT USING (true);

DROP POLICY IF EXISTS players_public_read ON public.players;
CREATE POLICY players_public_read ON public.players FOR SELECT USING (true);

DROP POLICY IF EXISTS matches_public_read ON public.matches;
CREATE POLICY matches_public_read ON public.matches FOR SELECT USING (true);

DROP POLICY IF EXISTS innings_public_read ON public.innings;
CREATE POLICY innings_public_read ON public.innings FOR SELECT USING (true);

DROP POLICY IF EXISTS balls_public_read ON public.balls;
CREATE POLICY balls_public_read ON public.balls FOR SELECT USING (true);

DROP POLICY IF EXISTS ai_commentary_public_read ON public.ai_commentary;
CREATE POLICY ai_commentary_public_read ON public.ai_commentary FOR SELECT USING (true);

DROP POLICY IF EXISTS match_summaries_public_read ON public.match_summaries;
CREATE POLICY match_summaries_public_read ON public.match_summaries FOR SELECT USING (true);

-- PREDICTIONS: strictly owner-scoped read/insert; scoring performed exclusively by server service role
DROP POLICY IF EXISTS predictions_select_own ON public.predictions;
CREATE POLICY predictions_select_own ON public.predictions
  FOR SELECT USING (auth.uid() = user_id OR public.is_admin());

DROP POLICY IF EXISTS predictions_insert_own ON public.predictions;
CREATE POLICY predictions_insert_own ON public.predictions
  FOR INSERT WITH CHECK (auth.uid() = user_id AND status = 'pending' AND points = 0);

DROP POLICY IF EXISTS prediction_results_select_own ON public.prediction_results;
CREATE POLICY prediction_results_select_own ON public.prediction_results
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.predictions pr
      WHERE pr.id = prediction_results.prediction_id AND pr.user_id = auth.uid()
    )
    OR public.is_admin()
  );

-- CHAT: public reads approved messages only; authenticated user inserts only as themselves via server moderation
DROP POLICY IF EXISTS chat_select_approved ON public.chat_messages;
CREATE POLICY chat_select_approved ON public.chat_messages
  FOR SELECT USING (
    moderation_status = 'approved'
    OR auth.uid() = user_id
    OR public.is_admin()
  );

-- AUDIT LOGS: admin only
DROP POLICY IF EXISTS audit_logs_admin_read ON public.audit_logs;
CREATE POLICY audit_logs_admin_read ON public.audit_logs
  FOR SELECT USING (public.is_admin());
