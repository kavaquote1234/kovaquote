ALTER TABLE users ADD COLUMN IF NOT EXISTS timezone_confirmed BOOLEAN NOT NULL DEFAULT FALSE;
-- A zone other than the historical default could only have been saved by the owner.
-- America/New_York is left unchanged here: that name alone does not show whether the owner chose it.
UPDATE users
SET timezone_confirmed = TRUE
WHERE timezone IS NOT NULL
  AND btrim(timezone) <> ''
  AND timezone <> 'America/New_York';
