-- Season navigation (src/domain/season-nav.ts): a season moved to the Archived row of the channel screen's season rows by
-- hand. Navigation only, additive and nullable: existing seasons stay where they are (null).
ALTER TABLE "seasons" ADD COLUMN IF NOT EXISTS "nav_archived_at" timestamp with time zone;--> statement-breakpoint
-- One More Orbit's Season 3 is moved to the Archived row (owner, 5 Dec 2026). Data only: its episodes, long videos, upload
-- flags and posts are untouched, and the channel's Series tab has "Show in the season rows again".
UPDATE "seasons" SET "nav_archived_at" = now()
WHERE "number" = 3 AND "nav_archived_at" IS NULL
  AND "series_id" IN (SELECT s."id" FROM "series" s JOIN "channels" c ON c."id" = s."channel_id" WHERE c."slug" = 'space');
