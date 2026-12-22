-- Extra facts about one answer: it was stopped, quotes that could not be found, or choices the AI offers.
ALTER TABLE messages ADD COLUMN IF NOT EXISTS notes jsonb NOT NULL DEFAULT '{}'::jsonb;
