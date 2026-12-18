-- ============================================================
-- 062: Expand conversation status options
-- ============================================================
-- Adds more granular conversation statuses beyond just
-- open/pending/closed. Also updates the CHECK constraint.
-- ============================================================

-- Drop existing check constraint
ALTER TABLE conversations DROP CONSTRAINT IF EXISTS conversations_status_check;

-- Add new constraint with expanded options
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

COMMENT ON COLUMN conversations.status IS
  'Estado de la conversacion: open=abierta, pending=pendiente, paid=compra pagada, shipped=enviado, delivered=entregado, not_interested=no interesado, closed=cerrada';
