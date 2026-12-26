-- =============================================================================
-- KRIKBUZZ LIVE — 006_chat_realtime_insert.sql
-- Enables authenticated fans to persist approved chat messages via Supabase RLS
-- when running standalone on Vercel without a separate Express backend.
-- =============================================================================

DROP POLICY IF EXISTS chat_insert_own_approved ON public.chat_messages;
CREATE POLICY chat_insert_own_approved ON public.chat_messages
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND moderation_status = 'approved'
  );
