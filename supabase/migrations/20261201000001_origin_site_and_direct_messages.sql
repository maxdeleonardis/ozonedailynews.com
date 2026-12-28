-- =============================================================================
-- Network User Origin Site + Live LinkedIn-Style Direct Messages & Forwarding
-- Safe to re-run (IF NOT EXISTS / DROP POLICY IF EXISTS).
-- =============================================================================

-- 1. Track which site in the network each user originally signed up on
ALTER TABLE public_profiles
  ADD COLUMN IF NOT EXISTS origin_site TEXT NOT NULL DEFAULT 'objectivewire.com';

CREATE INDEX IF NOT EXISTS idx_pp_origin_site ON public_profiles (origin_site);

-- 2. Extend notifications.type to support direct_message alerts
ALTER TABLE notifications DROP CONSTRAINT IF EXISTS notifications_type_check;
ALTER TABLE notifications
  ADD CONSTRAINT notifications_type_check
  CHECK (type IN ('mention', 'reply', 'follow', 'story_update', 'fact_check_approved', 'direct_message'));

-- 3. Direct Messages (1:1 messaging + forwarding articles, comments & quotes)
CREATE TABLE IF NOT EXISTS direct_messages (
  id            UUID        DEFAULT gen_random_uuid() PRIMARY KEY,
  sender_id     UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  recipient_id  UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  body          TEXT        NOT NULL CHECK (char_length(body) <= 2000),
  article_slug  TEXT,
  article_title TEXT,
  quoted_text   TEXT        CHECK (char_length(quoted_text) <= 800),
  source_urls   TEXT[]      NOT NULL DEFAULT '{}',
  site_domain   TEXT        NOT NULL DEFAULT 'objectivewire.com',
  read_at       TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (sender_id <> recipient_id)
);

CREATE INDEX IF NOT EXISTS idx_dm_sender    ON direct_messages (sender_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_dm_recipient ON direct_messages (recipient_id, created_at DESC);

ALTER TABLE direct_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "dm_read_participants" ON direct_messages;
CREATE POLICY "dm_read_participants" ON direct_messages
  FOR SELECT TO authenticated USING (auth.uid() = sender_id OR auth.uid() = recipient_id);

DROP POLICY IF EXISTS "dm_insert_sender" ON direct_messages;
CREATE POLICY "dm_insert_sender" ON direct_messages
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = sender_id);

DROP POLICY IF EXISTS "dm_update_recipient" ON direct_messages;
CREATE POLICY "dm_update_recipient" ON direct_messages
  FOR UPDATE TO authenticated USING (auth.uid() = recipient_id) WITH CHECK (auth.uid() = recipient_id);
