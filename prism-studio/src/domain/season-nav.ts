// The season rows at the top of a channel's /m screen (owner's request, 5 Dec 2026: "make the season navigation easier to
// use"). This is navigation only: no episode, upload flag, post or file is touched, and the Library / Upload Desk /
// Channel details lists keep using the archive rules in season-archive.ts.
//
//  - An episode marked uploaded (episodeUploaded: every Uploaded button in use) is left out of its season row. It stays
//    reachable through the channel's Published tab, which the Archived row links to ("Uploaded episodes · N").
//  - A season whose real episodes are all uploaded moves to the Archived row, even while its long video still waits for
//    "Uploaded on YouTube" (the Library keeps that season in the working lists until the long video is marked too).
//  - A season tucked away by hand (seasons.nav_archived_at, "Move to the Archived row" on the channel's Series tab) moves
//    to the Archived row the same way, with its own label, whatever its upload flags say. Undo brings it back.
//  - A season archived by the full rule (season-archive.ts) keeps its existing chip, "Season N · uploaded", to the Library.
import type { SeasonState } from "./season-archive";

export type NavSeason = Pick<SeasonState, "id" | "seriesId" | "number" | "label" | "episodes" | "uploaded"> & { navArchivedAt: Date | null };
export type NavChip = { id: string; text: string; title: string; href: string };

export function buildNav<S extends { id: string }, E extends { id: string }>(input: {
  slug: string;
  /** the working seasons as listed before this rule, each with all its episodes */
  series: { series: S; episodes: E[] }[];
  loose: E[];
  /** every season of the channel, with its upload counts and manual archive date */
  seasons: readonly NavSeason[];
  /** seasons archived by the full rule (shown in the Library) */
  archived: readonly { id: string; number: number; label: string; episodes: number }[];
  /** episodes marked uploaded on every Uploaded button in use */
  uploadedIds: ReadonlySet<string>;
}) {
  const { slug, uploadedIds } = input;
  const rows: { series: S; episodes: (E & { n: number })[] }[] = [];
  const moved: (NavChip & { number: number })[] = [];
  for (const x of input.series) {
    const season = input.seasons.find((s) => s.seriesId === x.series.id);
    const allUploaded = !!season && season.episodes > 0 && season.uploaded === season.episodes;
    if (season && (season.navArchivedAt || allUploaded)) {
      // the season's own tab is where its episodes (and the way back) are
      moved.push({
        id: season.id, number: season.number, href: `/channels/${slug}?tab=series`,
        text: `${season.label} · ${allUploaded ? "uploaded" : "archived"}`,
        title: allUploaded
          ? `${season.label}: every episode is uploaded (its long video, if any, is not marked uploaded yet)`
          : `${season.label}: moved to the Archived row by hand, ${season.uploaded} of ${season.episodes} episodes uploaded`,
      });
      continue;
    }
    // each keeps its real place in the season (04 stays 04 when 01-03 are uploaded)
    const left = x.episodes.map((e, i) => ({ ...e, n: i + 1 })).filter((e) => !uploadedIds.has(e.id));
    if (left.length) rows.push({ series: x.series, episodes: left });
  }
  const loose = input.loose.filter((e) => !uploadedIds.has(e.id));
  const uploadedCount = [...input.series.flatMap((x) => x.episodes), ...input.loose].filter((e) => uploadedIds.has(e.id)).length;
  const full: (NavChip & { number: number })[] = input.archived.map((a) => ({
    id: a.id, number: a.number, text: `${a.label} · uploaded`, title: `${a.label}: uploaded everywhere`, href: `/library#archived-${slug}`,
  }));
  const chips: NavChip[] = [...full, ...moved].sort((a, b) => a.number - b.number).map(({ number: _n, ...c }) => c);
  if (uploadedCount) chips.push({
    id: "uploaded-episodes", text: `Uploaded episodes · ${uploadedCount}`, href: `/channels/${slug}?tab=published`,
    title: "Episodes marked uploaded: they are listed under Channel details → Published",
  });
  return { rows, loose, chips, uploadedCount };
}

/** The seasons moved to the Archived row by hand. Their posts (Ready to post and Queue on the channel screen) are left out:
 *  an archived season asks for nothing more. Only that screen: the Upload Desk, the wall and the calendar are unchanged. */
export const navArchivedSeasonIds = (seasons: readonly { id: string; navArchivedAt: Date | null }[]): ReadonlySet<string> =>
  new Set(seasons.filter((x) => x.navArchivedAt).map((x) => x.id));
