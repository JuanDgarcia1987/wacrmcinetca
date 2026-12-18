-- ============================================================
-- 062: Expand conversation status options
-- ============================================================
ALTER TABLE conversations DROP CONSTRAINT IF EXISTS conversations_status_check;
ALTER TABLE conversations ADD CONSTRAINT conversations_status_check
  CHECK (status IN (
    'open',
    'pending',
    'paid',
    'shipped',
    'delivered',
    'not_interested',
    'closed'
  ));
