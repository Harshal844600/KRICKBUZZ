-- =============================================================================
-- KRIKBUZZ LIVE — 005_fix_profiles_rls_recursion.sql
-- Run this once in Supabase SQL Editor to fix error 42P17:
-- "infinite recursion detected in policy for relation profiles"
-- Also backfills missing public.profiles rows for any existing auth.users accounts.
-- =============================================================================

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

DROP POLICY IF EXISTS predictions_select_own ON public.predictions;
CREATE POLICY predictions_select_own ON public.predictions
  FOR SELECT USING (auth.uid() = user_id OR public.is_admin());

DROP POLICY IF EXISTS prediction_results_select_own ON public.prediction_results;
CREATE POLICY prediction_results_select_own ON public.prediction_results
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.predictions pr
      WHERE pr.id = prediction_results.prediction_id AND pr.user_id = auth.uid()
    )
    OR public.is_admin()
  );

DROP POLICY IF EXISTS chat_select_approved ON public.chat_messages;
CREATE POLICY chat_select_approved ON public.chat_messages
  FOR SELECT USING (
    moderation_status = 'approved'
    OR auth.uid() = user_id
    OR public.is_admin()
  );

DROP POLICY IF EXISTS audit_logs_admin_read ON public.audit_logs;
CREATE POLICY audit_logs_admin_read ON public.audit_logs
  FOR SELECT USING (public.is_admin());

-- Ensure any already-signed-up auth.users have matching public.profiles rows
INSERT INTO public.profiles (id, name, email, role)
SELECT
  u.id,
  COALESCE(NULLIF(TRIM(u.raw_user_meta_data->>'name'), ''), SPLIT_PART(u.email, '@', 1)),
  LOWER(u.email),
  'fan'
FROM auth.users u
WHERE u.email IS NOT NULL
ON CONFLICT (id) DO NOTHING;
