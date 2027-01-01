-- Case details are saved against the version a person was looking at.
ALTER TABLE injury_cases ADD COLUMN IF NOT EXISTS revision int NOT NULL DEFAULT 0;

-- A bill from before the date of loss is left out of the specials until a person chooses to count it.
ALTER TABLE facts ADD COLUMN IF NOT EXISTS early_ok boolean NOT NULL DEFAULT false;
