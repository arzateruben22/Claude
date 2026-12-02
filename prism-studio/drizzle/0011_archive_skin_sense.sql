-- Skin Sense is archived (owner, 2 Dec 2026: the studio focuses on One More Orbit, Reality Rulebook and Possibility Lab).
-- Data only: nothing is deleted (its episodes, publications, lessons, rewards and analytics stay as the backup), and
-- Settings → Archived channels restores it.
UPDATE "channels" SET "archived_at" = now(), "updated_at" = now() WHERE "slug" = 'skincare' AND "archived_at" IS NULL;
