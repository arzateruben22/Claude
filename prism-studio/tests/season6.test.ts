// Season 6 (owner, 17 Dec 2026): Possibility Lab's standalone one-minute Shorts. film.json's "upload" block (the approved
// YouTube description, hashtags, tags and SRT) replaces the engine's text word for word; the synthetic voice is disclosed.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq, freshDb, S } from "./helpers";
import type { DB } from "../src/db/client";
import { parsePostingNotes } from "../src/domain/metadata";

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "season6-"));
process.env.FILMS_REPO_ROOT = ROOT;
const { importEpisodes } = await import("../scripts/import-episodes");

const write = (rel: string, body: string) => { const f = path.join(ROOT, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, body); };
const W = "films/channels/whatif";
const SRT = "1\n00:00:00,000 --> 00:00:01,000\nWhat if your\n";
// Season 6's first folder is ep36; Seasons 1-5 are made from their slates as usual
write(`${W}/ep36/script.md`, "# Possibility Lab S6 hair\n\n## hook {q}\nvo: What if your hair grew one foot every minute?\n\n## body {b}\nvo: By breakfast, you need a ponytail. Real hair grows about half an inch a month.\n\n## takeaway {t}\nvo: Grandpa finally has a scarf for winter.\n");
write(`${W}/ep36/film.json`, JSON.stringify({ id: "hair", dur: 40, title: { title: "What if your hair grew one foot every minute?" }, disclosures: { realVoice: false, aiVoice: true, aiVisuals: true },
  upload: { description: "By breakfast you need a ponytail.\nWhat's real: hair grows about half an inch a month.", hashtags: "#shorts #whatif #hair", tags: ["what if", "hair", "possibility lab"], srt: SRT } }));
write(`${W}/ep36/claims.json`, JSON.stringify([{ id: "c1", claim: "Hair grows about half an inch a month", source_title: "Source not chosen yet", source_url: "", status: "OPEN" }]));
write(`${W}/ep36/out/possibility-lab-s6-hair-9x16.mp4`, "hair video");
write(`${W}/ep36/out/packaging.json`, JSON.stringify({ version: 1, format: "short", winner: { title: "What if your hair grew one foot every minute?" } }));

let db: DB, end: () => Promise<void>;
beforeAll(async () => ({ db, end } = await freshDb()));
afterAll(async () => { await end(); fs.rmSync(ROOT, { recursive: true, force: true }); });

describe("importing a Season 6 Short", () => {
  it("lands in Season 6, episode 1 of 3, with the approved description, hashtags, tags and captions", async () => {
    await importEpisodes(db);
    const [ch] = await db.select().from(S.channels).where(eq(S.channels.slug, "whatif"));
    const [e] = await db.select().from(S.episodes).where(and(eq(S.episodes.channelId, ch.id), eq(S.episodes.number, 36)));
    const [se] = await db.select().from(S.series).where(eq(S.series.id, e.seriesId!));
    expect(se.title).toBe("Season 6: Quick what-ifs");
    expect(e).toMatchObject({ seriesOrder: 1, state: "ready_for_review", title: "What if your hair grew one foot every minute?" });
    expect(e.captionsSrt).toBe(SRT);
    expect(await db.select().from(S.episodes).where(and(eq(S.episodes.channelId, ch.id), eq(S.episodes.number, 38)))).toHaveLength(1);   // planned from the slate
    const [v] = await db.select().from(S.versions).where(eq(S.versions.episodeId, e.id));
    const [yt] = (await db.select().from(S.platformExports).where(eq(S.platformExports.versionId, v.id))).filter((x) => x.platform === "youtube");
    expect(yt.caption).toBe("By breakfast you need a ponytail.\nWhat's real: hair grows about half an inch a month.");
    expect(yt.hashtags).toBe("#shorts #whatif #hair");
    expect(parsePostingNotes(yt.postingNotes).tags).toBe("what if, hair, possibility lab");
    expect(yt.disclosures).toMatchObject({ aiVoice: true, aiVisuals: true });
    // TikTok and Instagram keep the engine's own text (no upload block applies to them)
    const tt = (await db.select().from(S.platformExports).where(eq(S.platformExports.versionId, v.id))).find((x) => x.platform === "tiktok")!;
    expect(tt.caption).not.toBe(yt.caption);
  });
});
