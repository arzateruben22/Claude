// The season rows at the top of a channel's /m screen (src/domain/season-nav.ts, owner's request 5 Dec 2026): uploaded
// episodes leave the rows, a season whose episodes are all uploaded (or that was moved by hand) goes to the Archived
// row, and the move by hand touches nothing but the navigation flag.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq, freshDb, S } from "./helpers";
import type { DB } from "../src/db/client";
import { buildNav, navArchivedSeasonIds, type NavSeason } from "../src/domain/season-nav";
import { navArchiveSeason, navRestoreSeason } from "../src/domain/season-nav-set";
import { seasonArchive, withHandArchived } from "../src/domain/season-archive";

const ep = (id: string) => ({ id, title: id });
const season = (o: Partial<NavSeason> & { id: string; seriesId: string; number: number; episodes: number; uploaded: number }): NavSeason =>
  ({ label: `Season ${o.number}`, navArchivedAt: null, ...o });
const base = { slug: "space", archived: [] as { id: string; number: number; label: string; episodes: number }[] };

describe("buildNav: what the season rows show", () => {
  it("leaves uploaded episodes out of a season row, keeping each one's real number", () => {
    const eps = ["a", "b", "c", "d"].map(ep);
    const n = buildNav({ ...base, series: [{ series: { id: "s3" }, episodes: eps }], loose: [], seasons: [season({ id: "x3", seriesId: "s3", number: 3, episodes: 4, uploaded: 2 })], uploadedIds: new Set(["a", "b"]) });
    expect(n.rows).toHaveLength(1);
    expect(n.rows[0].episodes.map((e) => [e.n, e.id])).toEqual([[3, "c"], [4, "d"]]);   // 03 and 04, not 01 and 02
    expect(n.uploadedCount).toBe(2);
    expect(n.chips.map((c) => c.text)).toEqual(["Uploaded episodes · 2"]);
    expect(n.chips[0].href).toBe("/channels/space?tab=published");
  });

  it("moves a season whose real episodes are all uploaded to the Archived row, even before its long video is marked", () => {
    const n = buildNav({ ...base, series: [{ series: { id: "s2" }, episodes: ["a", "b"].map(ep) }, { series: { id: "s3" }, episodes: ["c", "d"].map(ep) }],
      loose: [], seasons: [season({ id: "x2", seriesId: "s2", number: 2, episodes: 2, uploaded: 2 }), season({ id: "x3", seriesId: "s3", number: 3, episodes: 2, uploaded: 0 })],
      uploadedIds: new Set(["a", "b"]) });
    expect(n.rows.map((r) => r.series.id)).toEqual(["s3"]);
    expect(n.chips.map((c) => c.text)).toEqual(["Season 2 · uploaded", "Uploaded episodes · 2"]);
  });

  it("a season with no real episodes is never treated as uploaded", () => {
    const n = buildNav({ ...base, series: [{ series: { id: "s4" }, episodes: [] }], loose: [], seasons: [season({ id: "x4", seriesId: "s4", number: 4, episodes: 0, uploaded: 0 })], uploadedIds: new Set() });
    expect(n.chips).toEqual([]);
    expect(n.rows).toEqual([]);   // nothing left to show in the row either
  });

  it("a season moved by hand goes to the Archived row whatever its upload flags say, labelled as archived", () => {
    const n = buildNav({ ...base, series: [{ series: { id: "s3" }, episodes: ["a", "b", "c"].map(ep) }], loose: [],
      seasons: [season({ id: "x3", seriesId: "s3", number: 3, episodes: 3, uploaded: 1, navArchivedAt: new Date() })], uploadedIds: new Set(["a"]) });
    expect(n.rows).toEqual([]);
    expect(n.chips.map((c) => c.text)).toEqual(["Season 3 · archived", "Uploaded episodes · 1"]);
    expect(n.chips[0].href).toBe("/channels/space?tab=series");   // the way back is on that tab
  });

  it("keeps the full rule's chips and orders the Archived row by season number", () => {
    const n = buildNav({ ...base, archived: [{ id: "x1", number: 1, label: "Season 1", episodes: 6 }, { id: "x2", number: 2, label: "Season 2", episodes: 6 }],
      series: [{ series: { id: "s3" }, episodes: ["a"].map(ep) }], loose: [], seasons: [season({ id: "x3", seriesId: "s3", number: 3, episodes: 1, uploaded: 0, navArchivedAt: new Date() })], uploadedIds: new Set() });
    expect(n.chips.map((c) => c.text)).toEqual(["Season 1 · uploaded", "Season 2 · uploaded", "Season 3 · archived"]);
    expect(n.chips[0].href).toBe("/library#archived-space");
  });

  it("hides uploaded loose episodes too", () => {
    const n = buildNav({ ...base, series: [], loose: ["a", "b"].map(ep), seasons: [], uploadedIds: new Set(["a"]) });
    expect(n.loose.map((e) => e.id)).toEqual(["b"]);
  });
});

describe("posts of a season moved by hand", () => {
  it("are identified by the season's own flag, and only that", () => {
    const ids = navArchivedSeasonIds([{ id: "a", navArchivedAt: new Date() }, { id: "b", navArchivedAt: null }]);
    expect([...ids]).toEqual(["a"]);
    expect(navArchivedSeasonIds([]).size).toBe(0);
  });
});

describe("the wall and the review queue leave a season archived by hand out", () => {
  it("adds the hand-archived seasons to the uploaded ones, and nothing else", () => {
    const st = (id: string, navArchivedAt: Date | null) => ({ id, navArchivedAt }) as unknown as Parameters<typeof withHandArchived>[0]["seasons"][number];
    const lessonSeasonIds = new Map([["long3", new Set(["s3"])], ["long34", new Set(["s3", "s4"])], ["long1", new Set(["s1"])]]);
    const a = { seasonIds: new Set(["s1", "s2"]), lessonIds: new Set(["long1"]), lessonSeasonIds,
      seasons: [st("s1", null), st("s2", null), st("s3", new Date()), st("s4", null)] };
    const w = withHandArchived(a);
    expect([...w.seasonIds].sort()).toEqual(["s1", "s2", "s3"]);
    // a long video leaves once all its seasons are archived; one that still has a working season stays
    expect([...w.lessonIds].sort()).toEqual(["long1", "long3"]);
    const none = { seasonIds: new Set(["s1"]), lessonIds: new Set<string>(), lessonSeasonIds, seasons: [st("s1", null), st("s4", null)] };
    expect(withHandArchived(none).seasonIds).toBe(none.seasonIds);   // unchanged when nothing was moved by hand
  });
});

describe("the move by hand touches nothing but the navigation flag", () => {
  let db: DB, end: () => Promise<void>;
  beforeAll(async () => { ({ db, end } = await freshDb()); });
  afterAll(async () => { await end(); });

  it("sets and clears seasons.nav_archived_at, audit-logged, idempotent, and leaves every episode and flag as it was", async () => {
    const [ch] = await db.select().from(S.channels).where(eq(S.channels.slug, "space"));
    const [se] = await db.insert(S.series).values({ channelId: ch.id, title: "Season 3: The Moon comes closer" }).returning();
    const [sn] = await db.insert(S.seasons).values({ seriesId: se.id, number: 3, title: "Season 3" }).returning();
    const [e1] = await db.insert(S.episodes).values({ channelId: ch.id, seriesId: se.id, seasonId: sn.id, number: 13, title: "Part 1", state: "published" }).returning();
    const before = JSON.stringify(await db.select().from(S.episodes));
    expect((await seasonArchive(db)).seasons.find((x) => x.id === sn.id)?.navArchivedAt).toBeNull();

    await navArchiveSeason(db, sn.id);
    const first = (await seasonArchive(db)).seasons.find((x) => x.id === sn.id)!.navArchivedAt;
    expect(first).toBeInstanceOf(Date);
    await navArchiveSeason(db, sn.id);   // idempotent: keeps its date
    expect((await seasonArchive(db)).seasons.find((x) => x.id === sn.id)!.navArchivedAt).toEqual(first);
    expect(JSON.stringify(await db.select().from(S.episodes))).toBe(before);   // not an episode changed
    expect((await seasonArchive(db)).seasons.find((x) => x.id === sn.id)!.archived).toBe(false);   // the Library's rule is not the navigation's

    await navRestoreSeason(db, sn.id);
    expect((await seasonArchive(db)).seasons.find((x) => x.id === sn.id)!.navArchivedAt).toBeNull();
    const log = await db.select().from(S.auditLog).where(eq(S.auditLog.entity, "season"));
    expect(log.map((l) => l.action).sort()).toEqual(["season.nav_archive", "season.nav_restore"]);
    expect(e1.id).toBeTruthy();
  });

  it("refuses an unknown season", async () => {
    await expect(navArchiveSeason(db, "00000000-0000-0000-0000-000000000000")).rejects.toThrow(/not found/);
  });
});
