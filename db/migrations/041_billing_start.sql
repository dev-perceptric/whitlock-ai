-- When billing was first turned on. Firms that signed up before then get a full trial from that day.
CREATE TABLE IF NOT EXISTS billing_start (
  only_row   boolean PRIMARY KEY DEFAULT true CHECK (only_row),
  started_at timestamptz NOT NULL DEFAULT now()
);
