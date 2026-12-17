-- ============================================================
-- 061: Conversation purchase tracking
-- ============================================================
-- Adds a timestamp column to conversations so we can avoid
-- sending duplicate Purchase events to Meta Conversions API
-- when an agent marks a conversation as sold.
-- ============================================================

ALTER TABLE conversations
  ADD COLUMN IF NOT EXISTS purchase_sent_at TIMESTAMPTZ;

COMMENT ON COLUMN conversations.purchase_sent_at IS
  'Timestamp when the Purchase conversion event was sent to Meta for this conversation. Null if not yet sent.';

-- Index for querying conversations that still need a purchase event sent
CREATE INDEX IF NOT EXISTS idx_conversations_purchase_sent_at
  ON conversations(purchase_sent_at)
  WHERE purchase_sent_at IS NULL;
