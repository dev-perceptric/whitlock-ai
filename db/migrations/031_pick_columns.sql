-- Review table columns can answer from a fixed list of choices ("Mutual", "One-way", "None").
ALTER TABLE review_columns DROP CONSTRAINT IF EXISTS review_columns_kind_check;
ALTER TABLE review_columns ADD CONSTRAINT review_columns_kind_check
  CHECK (kind IN ('text', 'verbatim', 'date', 'money', 'yes_no', 'number', 'list', 'playbook', 'tag'));
ALTER TABLE review_columns ADD COLUMN IF NOT EXISTS options text[] NOT NULL DEFAULT '{}';
