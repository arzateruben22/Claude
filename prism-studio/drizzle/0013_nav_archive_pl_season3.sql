-- Possibility Lab's Season 3 is moved to the Archived row of the season navigation (owner, 5 Dec 2026), as One More
-- Orbit's was in 0012. Data only: its episodes, long videos, upload flags and posts are untouched, and the channel's Series
-- tab has "Show in the season rows again".
UPDATE "seasons" SET "nav_archived_at" = now()
WHERE "number" = 3 AND "nav_archived_at" IS NULL
  AND "series_id" IN (SELECT s."id" FROM "series" s JOIN "channels" c ON c."id" = s."channel_id" WHERE c."slug" = 'whatif');
