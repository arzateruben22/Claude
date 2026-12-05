// Move a season to the Archived row of its channel's season navigation, or back (src/domain/season-nav.ts). Navigation
// only: nothing is deleted and no episode, upload flag or post changes. Audit-logged; both are idempotent.
import { eq } from "drizzle-orm";
import { seasons, series } from "../db/schema";
import { audit, type Conn, DomainError } from "./core";

async function seasonRow(c: Conn, id: string) {
  const [r] = await c.select({ id: seasons.id, number: seasons.number, navArchivedAt: seasons.navArchivedAt, title: series.title, channelId: series.channelId })
    .from(seasons).innerJoin(series, eq(series.id, seasons.seriesId)).where(eq(seasons.id, id));
  if (!r) throw new DomainError("not_found", "season not found");
  return r;
}

/** "Move to the Archived row": the season leaves the season rows at the top of the channel screen. */
export async function navArchiveSeason(c: Conn, id: string) {
  const r = await seasonRow(c, id);
  if (r.navArchivedAt) return r;
  await c.update(seasons).set({ navArchivedAt: new Date() }).where(eq(seasons.id, id));
  await audit(c, "owner", "season.nav_archive", "season", id, { series: r.title, number: r.number });
  return { ...r, navArchivedAt: new Date() };
}

/** "Show in the season rows again". */
export async function navRestoreSeason(c: Conn, id: string) {
  const r = await seasonRow(c, id);
  if (!r.navArchivedAt) return r;
  await c.update(seasons).set({ navArchivedAt: null }).where(eq(seasons.id, id));
  await audit(c, "owner", "season.nav_restore", "season", id, { series: r.title, number: r.number });
  return { ...r, navArchivedAt: null };
}
