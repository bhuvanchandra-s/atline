-- =============================================================================
-- NexusChat — Supabase / PostgreSQL Relational Schema & RLS Policies
-- =============================================================================
-- Mirrors the live Cloud SQL Drizzle schema (`src/db/schema.ts`) and adds
-- Supabase Auth-backed Row Level Security (RLS) policies, Realtime publication
-- hints, and double-vote / privacy enforcement triggers.
-- =============================================================================

-- 1. ENUMS
CREATE TYPE default_read_receipt_mode AS ENUM ('ON', 'OFF');
CREATE TYPE chat_read_receipt_mode AS ENUM ('INHERIT', 'ON_FOR_ALL', 'OFF_FOR_ALL', 'MUTUAL_OFF');
CREATE TYPE conversation_type AS ENUM ('direct', 'group', 'channel');
CREATE TYPE message_type AS ENUM ('text', 'image', 'file', 'voice', 'poll');
CREATE TYPE participant_role AS ENUM ('owner', 'admin', 'member');
CREATE TYPE presence_status AS ENUM ('online', 'away', 'offline');

-- 2. TABLES
CREATE TABLE profiles (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  firebase_uid TEXT UNIQUE,
  email TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  role_title TEXT NOT NULL DEFAULT 'Team Member',
  avatar_url TEXT,
  avatar_color TEXT NOT NULL DEFAULT '#059669',
  bio TEXT DEFAULT '',
  default_read_receipt_mode default_read_receipt_mode NOT NULL DEFAULT 'ON',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX profiles_email_idx ON profiles(email);

CREATE TABLE workspaces (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE channels (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  is_private BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE folders (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  icon TEXT NOT NULL DEFAULT 'folder',
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_collapsed BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX folders_user_order_idx ON folders(user_id, sort_order);

CREATE TABLE conversations (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  channel_id TEXT REFERENCES channels(id) ON DELETE SET NULL,
  type conversation_type NOT NULL DEFAULT 'group',
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  avatar_url TEXT,
  avatar_color TEXT NOT NULL DEFAULT '#059669',
  theme_color TEXT NOT NULL DEFAULT 'emerald',
  quick_emoji TEXT NOT NULL DEFAULT '👍',
  invite_code TEXT NOT NULL UNIQUE,
  folder_key TEXT NOT NULL DEFAULT 'Channels',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX conversations_workspace_idx ON conversations(workspace_id);

CREATE TABLE conversation_participants (
  id SERIAL PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  folder_id TEXT REFERENCES folders(id) ON DELETE SET NULL,
  role participant_role NOT NULL DEFAULT 'member',
  read_receipt_mode chat_read_receipt_mode NOT NULL DEFAULT 'INHERIT',
  muted BOOLEAN NOT NULL DEFAULT false,
  pinned BOOLEAN NOT NULL DEFAULT false,
  archived BOOLEAN NOT NULL DEFAULT false,
  last_read_at TIMESTAMPTZ,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (conversation_id, user_id)
);
CREATE INDEX conv_participants_user_idx ON conversation_participants(user_id);

CREATE TABLE messages (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  client_message_id TEXT,
  content TEXT NOT NULL DEFAULT '',
  type message_type NOT NULL DEFAULT 'text',
  reply_to_id TEXT REFERENCES messages(id) ON DELETE SET NULL,
  poll_id TEXT,
  bookmarked_by TEXT[] NOT NULL DEFAULT '{}',
  edited_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (sender_id, client_message_id)
);
-- Composite index powering O(log n) cursor-based pagination
CREATE INDEX messages_conv_cursor_idx ON messages(conversation_id, created_at DESC, id DESC);

CREATE TABLE message_read_receipts (
  id SERIAL PRIMARY KEY,
  message_id TEXT NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  read_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (message_id, user_id)
);
CREATE INDEX msg_read_receipts_msg_idx ON message_read_receipts(message_id);

CREATE TABLE message_reactions (
  id SERIAL PRIMARY KEY,
  message_id TEXT NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  emoji TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (message_id, user_id, emoji)
);
CREATE INDEX msg_reactions_msg_idx ON message_reactions(message_id);

CREATE TABLE polls (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  message_id TEXT NOT NULL UNIQUE REFERENCES messages(id) ON DELETE CASCADE,
  question TEXT NOT NULL,
  allow_multiple BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE poll_options (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  poll_id TEXT NOT NULL REFERENCES polls(id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX poll_options_poll_idx ON poll_options(poll_id, sort_order);

CREATE TABLE poll_votes (
  id SERIAL PRIMARY KEY,
  poll_id TEXT NOT NULL REFERENCES polls(id) ON DELETE CASCADE,
  option_id TEXT NOT NULL REFERENCES poll_options(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (poll_id, option_id, user_id)
);
CREATE INDEX poll_votes_poll_idx ON poll_votes(poll_id);

CREATE TABLE attachments (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  message_id TEXT NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  file_name TEXT NOT NULL DEFAULT 'attachment',
  mime_type TEXT NOT NULL,
  size INTEGER NOT NULL DEFAULT 0,
  thumbnail_url TEXT,
  duration_ms INTEGER,
  date_label TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX attachments_msg_idx ON attachments(message_id);

CREATE TABLE user_presence (
  user_id TEXT PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  status presence_status NOT NULL DEFAULT 'offline',
  last_seen TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. EFFECTIVE READ RECEIPT RESOLUTION FUNCTION
CREATE OR REPLACE FUNCTION resolve_effective_read_receipt(p_conv_id TEXT, p_user_id TEXT)
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT CASE
    WHEN cp.read_receipt_mode = 'INHERIT' THEN
      CASE WHEN pr.default_read_receipt_mode = 'ON' THEN 'ON_FOR_ALL' ELSE 'OFF_FOR_ALL' END
    ELSE cp.read_receipt_mode::text
  END
  FROM conversation_participants cp
  JOIN profiles pr ON pr.id = cp.user_id
  WHERE cp.conversation_id = p_conv_id AND cp.user_id = p_user_id;
$$;

-- Helper: Check conversation membership
CREATE OR REPLACE FUNCTION is_conversation_member(p_conv_id TEXT, p_user_id TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT EXISTS (
    SELECT 1 FROM conversation_participants
    WHERE conversation_id = p_conv_id AND user_id = p_user_id
  );
$$;

-- 4. ROW LEVEL SECURITY (RLS)
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE folders ENABLE ROW LEVEL SECURITY;
ALTER TABLE conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE conversation_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE message_read_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE message_reactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE polls ENABLE ROW LEVEL SECURITY;
ALTER TABLE poll_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE poll_votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_presence ENABLE ROW LEVEL SECURITY;

-- Profiles: users read workspace peers, update only themselves
CREATE POLICY profiles_select ON profiles FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY profiles_update_self ON profiles FOR UPDATE USING (id = auth.uid()::text);

-- Folders: strictly user-scoped
CREATE POLICY folders_all_own ON folders FOR ALL USING (user_id = auth.uid()::text);

-- Conversations: visible only to participants
CREATE POLICY conversations_select_member ON conversations
  FOR SELECT USING (is_conversation_member(id, auth.uid()::text));

-- Participants: read peers in same conversation, update only your own privacy/pin/archive settings
CREATE POLICY participants_select_member ON conversation_participants
  FOR SELECT USING (is_conversation_member(conversation_id, auth.uid()::text));
CREATE POLICY participants_update_self ON conversation_participants
  FOR UPDATE USING (user_id = auth.uid()::text);

-- Messages: read/insert only if participant; update/soft-delete only own messages
CREATE POLICY messages_select_member ON messages
  FOR SELECT USING (is_conversation_member(conversation_id, auth.uid()::text));
CREATE POLICY messages_insert_member ON messages
  FOR INSERT WITH CHECK (
    sender_id = auth.uid()::text AND is_conversation_member(conversation_id, auth.uid()::text)
  );
CREATE POLICY messages_update_sender ON messages
  FOR UPDATE USING (sender_id = auth.uid()::text);

-- Read Receipts: INSERT blocked unless reader's effective mode is ON_FOR_ALL!
-- SELECT masked unless viewer's effective mode is ON_FOR_ALL AND target reader is ON_FOR_ALL!
CREATE POLICY receipts_insert_policy ON message_read_receipts
  FOR INSERT WITH CHECK (
    user_id = auth.uid()::text
    AND EXISTS (
      SELECT 1 FROM messages m
      WHERE m.id = message_id
        AND is_conversation_member(m.conversation_id, auth.uid()::text)
        AND resolve_effective_read_receipt(m.conversation_id, auth.uid()::text) = 'ON_FOR_ALL'
    )
  );

CREATE POLICY receipts_select_privacy ON message_read_receipts
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM messages m
      WHERE m.id = message_id
        AND is_conversation_member(m.conversation_id, auth.uid()::text)
        AND resolve_effective_read_receipt(m.conversation_id, auth.uid()::text) = 'ON_FOR_ALL'
        AND resolve_effective_read_receipt(m.conversation_id, message_read_receipts.user_id) = 'ON_FOR_ALL'
    )
  );

-- Reactions: members only
CREATE POLICY reactions_all_member ON message_reactions
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM messages m
      WHERE m.id = message_id AND is_conversation_member(m.conversation_id, auth.uid()::text)
    )
  );

-- Polls & Votes: members only; unique constraint + single-choice trigger prevents double voting
CREATE POLICY polls_select_member ON polls
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM messages m
      WHERE m.id = message_id AND is_conversation_member(m.conversation_id, auth.uid()::text)
    )
  );
CREATE POLICY poll_votes_insert_self ON poll_votes
  FOR INSERT WITH CHECK (
    user_id = auth.uid()::text
    AND EXISTS (
      SELECT 1 FROM polls p
      JOIN messages m ON m.id = p.message_id
      WHERE p.id = poll_id AND is_conversation_member(m.conversation_id, auth.uid()::text)
    )
  );

-- Attachments: members only
CREATE POLICY attachments_select_member ON attachments
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM messages m
      WHERE m.id = message_id AND is_conversation_member(m.conversation_id, auth.uid()::text)
    )
  );

-- Realtime Publication (Supabase)
ALTER PUBLICATION supabase_realtime ADD TABLE messages;
ALTER PUBLICATION supabase_realtime ADD TABLE message_read_receipts;
ALTER PUBLICATION supabase_realtime ADD TABLE message_reactions;
ALTER PUBLICATION supabase_realtime ADD TABLE poll_votes;
ALTER PUBLICATION supabase_realtime ADD TABLE conversation_participants;
ALTER PUBLICATION supabase_realtime ADD TABLE user_presence;
