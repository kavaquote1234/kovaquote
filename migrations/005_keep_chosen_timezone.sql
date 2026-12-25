-- Repair databases that already applied the first version of 004.
-- Confirm only zones that could not have come from the historical default.
-- Do not mark America/New_York confirmed or unconfirmed from the zone name alone.
UPDATE users
SET timezone_confirmed = TRUE
WHERE COALESCE(timezone_confirmed, FALSE) = FALSE
  AND timezone IS NOT NULL
  AND btrim(timezone) <> ''
  AND timezone <> 'America/New_York';
