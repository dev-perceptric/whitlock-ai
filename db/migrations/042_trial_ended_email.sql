-- One more trial email: the trial has ended, and the firm's files are safe.
ALTER TABLE trial_emails DROP CONSTRAINT IF EXISTS trial_emails_kind_check;
ALTER TABLE trial_emails ADD CONSTRAINT trial_emails_kind_check CHECK (kind IN ('day1', 'day7', 'ending', 'ended'));
