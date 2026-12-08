// Read models for the screens. Server-only: every function here runs in a server component or action.
import "server-only";
import fs from "node:fs";
import path from "node:path";
import { cache } from "react";
import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, lt, ne, or, sql, type SQL } from "drizzle-orm";
import { db, type DB } from "@/db/client";
import * as S from "@/db/schema";
import { settings } from "@/domain/core";
import { channelEpisodes, demoFilter } from "@/domain/demo";
import { canUsePaidGeneration, costEntries, costTotals, monthsBack } from "@/domain/costs";
import { channelXp, requirementsFor } from "@/domain/living";
import { rewardBalances } from "@/domain/rewards";
import { pullStates } from "@/domain/api-analytics";
import { listDevices, pushStatus, recentPushEvents } from "@/domain/push";
import { currentApproval } from "@/domain/approvals";
import { CHANNELS, OFFICIAL, PLANNED_SEASONS, youtubeStudioFor } from "@/domain/catalog";
import { achievementOnActiveChannel, activeChannelBySlug, activeChannels, archivedChannels, isArchived, onActiveChannel } from "@/domain/channels";
import { plannedSeason, seasonLine, seasonProgress, type SeasonProgress } from "@/domain/season";
import {
  archivedSeasonOf, inArchivedSeason, lessonOnWorkingSeason, onWorkingSeason, seasonArchive, seriesOnWorkingSeason, withHandArchived, type ArchivedSeason, type SeasonArchive,
} from "@/domain/season-archive";
import { slotsForDate } from "@/domain/schedule";
import { episodeUploaded, INSTAGRAM_ON, onActivePlatform, placementDestinations, platformActive } from "@/domain/publications";
import { buildNav, navArchivedSeasonIds } from "@/domain/season-nav";
import { lessonPublished, lessonSeasons, loadSeasonIndex, longVideoLabel, PUBLISHED_AFTER_MS } from "@/domain/published";
import { addDays, formatLocal, localDate, localMonth, zonedTimeToUtc } from "@/domain/time";
import { INSTAGRAM_SLUG, rigLayout, type RigPosition } from "@/lib/rig";
import { resolveMedia } from "@/lib/media";
import { STATE_LABEL } from "@/lib/format";
import type { Packaging } from "@/domain/packaging";

export type Channel = typeof S.channels.$inferSelect;
export type Destination = typeof S.destinations.$inferSelect;

export async function studio() {
  return settings(db());
}

/** The archived (uploaded) seasons (src/domain/season-archive.ts), worked out once per request: every working list
 *  below leaves their rows out with onWorkingSeason / lessonOnWorkingSeason / seriesOnWorkingSeason. */
export const workingSeasons = cache((): Promise<SeasonArchive> => seasonArchive(db()));

export async function channelsWithWorlds() {
  const d = db();
  const chans = await activeChannels(d);
  const crs = await d.select().from(S.creations);
  const counts = await d.select({ channelId: S.episodes.channelId, state: S.episodes.state, n: sql<number>`count(*)::int` })
    .from(S.episodes).where(eq(S.episodes.isDemo, false)).groupBy(S.episodes.channelId, S.episodes.state);
  const pending = await d.select().from(S.evolutions).where(isNull(S.evolutions.evolvedAt));
  return Promise.all(chans.map(async (c) => {
    const cr = crs.find((x) => x.channelId === c.id)!;
    const byState = Object.fromEntries(counts.filter((x) => x.channelId === c.id).map((x) => [x.state, x.n])) as Record<string, number>;
    return { ...c, creation: cr, xp: await channelXp(d, c.id), byState, canEvolve: pending.some((e) => e.channelId === c.id) };
  }));
}

/** An active channel by slug; null for an archived (or unknown) one, so its pages answer 404. */
export async function channelBySlug(slug: string) {
  return activeChannelBySlug(db(), slug);
}

/** Every account of the active channels, plus the shared Instagram. */
export async function destinationsAll() {
  const d = db();
  const dests = await d.select().from(S.destinations).where(onActiveChannel(S.destinations.channelId));
  const chans = await activeChannels(d);
  const order = (x: Destination) => (x.channelId ? chans.findIndex((c) => c.id === x.channelId) : 99) * 10 + ["youtube", "tiktok", "instagram"].indexOf(x.platform);
  return dests.sort((a, b) => order(a) - order(b)).map((x) => ({ ...x, channel: chans.find((c) => c.id === x.channelId) ?? null }));
}

/** A channel's episodes; demo ones only when Settings → "Show demo data" is on (they stay labelled DEMO). */
export async function episodesFor(channelId: string, show?: boolean) {
  return channelEpisodes(db(), channelId, show);
}

export async function episodeFull(id: string) {
  const d = db();
  const [ep] = await d.select().from(S.episodes).where(eq(S.episodes.id, id));
  if (!ep) return null;
  const [channel] = await d.select().from(S.channels).where(eq(S.channels.id, ep.channelId));
  if (isArchived(channel)) return null;   // an archived channel's episodes answer 404
  const vers = await d.select().from(S.versions).where(eq(S.versions.episodeId, id)).orderBy(desc(S.versions.versionNo));
  const current = vers.find((v) => !v.superseded) ?? null;
  const exports = current ? await d.select().from(S.platformExports).where(eq(S.platformExports.versionId, current.id)) : [];
  // the channel's accounts, and the shared Instagram only while it is on (placementDestinations): off, the episode has
  // no Instagram placement, tab or button (its Instagram export and any publication row stay in the database as they are)
  const dests = await placementDestinations(d, ep.channelId);
  const pubs = await d.select().from(S.publications).where(eq(S.publications.episodeId, id));
  const approvalsAll = await d.select().from(S.approvals).where(eq(S.approvals.episodeId, id)).orderBy(desc(S.approvals.approvedAt));
  const placements = await Promise.all(dests.map(async (dest) => {
    const x = exports.find((e) => e.platform === dest.platform) ?? null;
    const live = x ? await currentApproval(d, x.id, dest.id) : null;
    const lastRevoked = approvalsAll.find((a) => a.destinationId === dest.id && a.revokedAt) ?? null;
    return { dest, export: x, approval: live, lastRevoked, publication: pubs.find((p) => p.destinationId === dest.id) ?? null };
  }));
  const srcs = await d.select().from(S.sources).where(eq(S.sources.episodeId, id)).orderBy(asc(S.sources.claimKey));
  const notes = await d.select().from(S.reviewNotes).where(eq(S.reviewNotes.episodeId, id)).orderBy(desc(S.reviewNotes.createdAt));
  const [se] = ep.seriesId ? await d.select().from(S.series).where(eq(S.series.id, ep.seriesId)) : [];
  // an uploaded season's episode still opens (read-only, from Library → Archived seasons)
  const archived = archivedSeasonOf(await workingSeasons(), ep);
  return { ep, channel, versions: vers, current, exports, placements, sources: srcs, notes, series: se ?? null, archived };
}

export async function reviewQueue() {
  const d = db();
  const s = await settings(d);
  const arch = await workingSeasons();
  const eps = await d.select().from(S.episodes).where(and(inArray(S.episodes.state, ["ready_for_review", "correction_needed"]), demoFilter(s.showDemo, S.episodes.isDemo), onActiveChannel(S.episodes.channelId),
    onWorkingSeason(withHandArchived(arch), S.episodes.seasonId))).orderBy(asc(S.episodes.updatedAt));   // a season archived by hand asks for no review
  return (await Promise.all(eps.map((e) => episodeFull(e.id)))).filter((f): f is NonNullable<typeof f> => !!f);
}

/** The review queue's order (ids and titles only), for Previous / Next on an episode page. */
export async function reviewOrder() {
  const d = db();
  const s = await settings(d);
  const arch = await workingSeasons();
  return d.select({ id: S.episodes.id, title: S.episodes.title }).from(S.episodes).where(and(inArray(S.episodes.state, ["ready_for_review", "correction_needed"]), demoFilter(s.showDemo, S.episodes.isDemo), onActiveChannel(S.episodes.channelId),
    onWorkingSeason(withHandArchived(arch), S.episodes.seasonId))).orderBy(asc(S.episodes.updatedAt));
}

const OPEN_STATUSES = ["planned", "ready", "handed_off"] as const;

/** Publications with everything a task needs: the episode, account, export, live approval, render and channel.
 *  Never an archived channel's, nor (unless `keepArchivedSeasons`) an archived season's, nor one on a platform not in
 *  use (Instagram while it is off: its planned or ready rows drop off every task list, unchanged). */
async function loadTasks(d: DB, where: SQL | undefined, o: { keepArchivedSeasons?: boolean } = {}) {
  const seasonsWhere = o.keepArchivedSeasons ? undefined : onWorkingSeason(await workingSeasons(), S.episodes.seasonId);
  const rows = await d.select({ p: S.publications, e: S.episodes, dest: S.destinations, x: S.platformExports })
    .from(S.publications)
    .innerJoin(S.episodes, eq(S.episodes.id, S.publications.episodeId))
    .innerJoin(S.destinations, eq(S.destinations.id, S.publications.destinationId))
    .leftJoin(S.platformExports, eq(S.platformExports.id, S.publications.exportId))
    .where(and(where, onActiveChannel(S.episodes.channelId), seasonsWhere, onActivePlatform(S.destinations.platform)))
    .orderBy(asc(S.publications.scheduledFor), asc(S.episodes.number));
  const chans = await activeChannels(d);
  const conns = await d.select({ destinationId: S.connections.destinationId, status: S.connections.status }).from(S.connections);
  const vers = rows.length ? await d.select().from(S.versions).where(inArray(S.versions.id, rows.flatMap((r) => (r.x ? [r.x.versionId] : [])).concat(["00000000-0000-0000-0000-000000000000"]))) : [];
  return Promise.all(rows.map(async (r) => {
    const approval = r.x ? await currentApproval(d, r.x.id, r.dest.id) : null;
    const version = r.x ? vers.find((v) => v.id === r.x!.versionId) ?? null : null;
    const channel = chans.find((c) => c.id === r.e.channelId)!;
    const connected = r.dest.publishMethod === "api" && conns.some((c) => c.destinationId === r.dest.id && c.status === "connected");
    return { ...r, approval, version, channel, connected };
  }));
}

/** Upload Desk: every publication that still needs the owner, grouped by when it's due. */
export async function uploadTasks() {
  const d = db();
  const s = await settings(d);
  const today = localDate(new Date(), s.timezone);
  const endOfToday = zonedTimeToUtc(addDays(today, 1), "00:00", s.timezone);
  const startOfToday = zonedTimeToUtc(today, "00:00", s.timezone);
  const tasks = await loadTasks(d, and(or(inArray(S.publications.status, [...OPEN_STATUSES]), and(inArray(S.publications.status, ["owner_reported", "scheduled_on_platform"]), gte(S.publications.reportedAt, startOfToday))), demoFilter(s.showDemo, S.episodes.isDemo)));
  const done = tasks.filter((t) => ["owner_reported", "scheduled_on_platform"].includes(t.p.status));
  const open = tasks.filter((t) => !done.includes(t));
  return {
    tz: s.timezone, today,
    due: open.filter((t) => t.p.scheduledFor && t.p.scheduledFor < endOfToday),
    later: open.filter((t) => t.p.scheduledFor && t.p.scheduledFor >= endOfToday).slice(0, 12),
    backlog: open.filter((t) => !t.p.scheduledFor),
    done,
    stopExternal: s.stopExternalActions, paused: s.globalPause,
  };
}
export type UploadTask = Awaited<ReturnType<typeof uploadTasks>>["due"][number];

export async function calendar(days = 7) {
  const d = db();
  const s = await settings(d);
  const today = localDate(new Date(), s.timezone);
  const start = zonedTimeToUtc(today, "00:00", s.timezone), end = zonedTimeToUtc(addDays(today, days), "00:00", s.timezone);
  // an uploaded (archived) season's posts are off the calendar; planning treats a slot one of them holds as free. A post
  // on a platform not in use (Instagram while it is off) is off it too.
  const arch = await workingSeasons();
  const rows = await d.select({ p: S.publications, e: S.episodes, dest: S.destinations })
    .from(S.publications).innerJoin(S.episodes, eq(S.episodes.id, S.publications.episodeId)).innerJoin(S.destinations, eq(S.destinations.id, S.publications.destinationId))
    .where(and(isNotNull(S.publications.scheduledFor), gte(S.publications.scheduledFor, start), lt(S.publications.scheduledFor, end), ne(S.publications.status, "cancelled"), demoFilter(s.showDemo, S.episodes.isDemo), onActiveChannel(S.episodes.channelId),
      onWorkingSeason(arch, S.episodes.seasonId), onActivePlatform(S.destinations.platform)))
    .orderBy(asc(S.publications.scheduledFor));
  const chans = await activeChannels(d);
  // the backlog planning would fill: real episodes only (planning never places demo ones)
  const backlog = await d.select({ n: sql<number>`count(*)::int` }).from(S.publications).innerJoin(S.episodes, eq(S.episodes.id, S.publications.episodeId))
    .innerJoin(S.destinations, eq(S.destinations.id, S.publications.destinationId))
    .where(and(isNull(S.publications.scheduledFor), inArray(S.publications.status, ["planned", "ready"]), eq(S.episodes.isDemo, false), onActiveChannel(S.episodes.channelId), onWorkingSeason(arch, S.episodes.seasonId),
      onActivePlatform(S.destinations.platform)));
  const bl = await d.select().from(S.blackouts).where(gte(S.blackouts.endsAt, start)).orderBy(asc(S.blackouts.startsAt));
  return { tz: s.timezone, today, days: Array.from({ length: days }, (_, i) => addDays(today, i)), rows: rows.map((r) => ({ ...r, channel: chans.find((c) => c.id === r.e.channelId)! })), backlog: backlog[0]?.n ?? 0, blackouts: bl, settings: s };
}

export async function jobsList() {
  const s = await settings(db());
  return db().select().from(S.jobs).where(and(demoFilter(s.showDemo, S.jobs.isDemo), onActiveChannel(S.jobs.channelId))).orderBy(desc(S.jobs.createdAt)).limit(60);
}

const METRICS = ["views", "likes", "comments", "shares", "avg_view_duration_s", "watch_time_s", "followers_gained"] as const;
/** Posted publications (all, or one episode's) with each metric's latest value, recent history and API pull state. */
export async function analyticsRows(o: { episodeId?: string } = {}) {
  const d = db();
  const s = await settings(d);
  const rows = await d.select({ p: S.publications, e: S.episodes, dest: S.destinations })
    .from(S.publications).innerJoin(S.episodes, eq(S.episodes.id, S.publications.episodeId)).innerJoin(S.destinations, eq(S.destinations.id, S.publications.destinationId))
    .where(and(or(inArray(S.publications.status, ["owner_reported", "scheduled_on_platform", "verified_published"]), eq(S.publications.simulated, true)), demoFilter(s.showDemo, S.episodes.isDemo),
      onActiveChannel(S.episodes.channelId), o.episodeId ? eq(S.publications.episodeId, o.episodeId) : undefined))
    .orderBy(desc(S.publications.reportedAt));
  const ids = rows.map((r) => r.p.id);
  const snaps = ids.length ? await d.select().from(S.metricSnapshots).where(inArray(S.metricSnapshots.publicationId, ids)).orderBy(desc(S.metricSnapshots.retrievedAt)) : [];
  const pulls = await pullStates(d, ids);
  const chans = await activeChannels(d);
  return rows.map((r) => ({
    ...r, channel: chans.find((c) => c.id === r.e.channelId)!,
    latest: Object.fromEntries(METRICS.map((m) => [m, snaps.find((s) => s.publicationId === r.p.id && s.metric === m) ?? null])) as Record<(typeof METRICS)[number], typeof S.metricSnapshots.$inferSelect | null>,
    history: snaps.filter((s) => s.publicationId === r.p.id).slice(0, 10),
    pull: pulls.get(r.p.id) ?? null,
  }));
}
export type AnalyticsRow = Awaited<ReturnType<typeof analyticsRows>>[number];

export async function rewardsView() {
  const d = db();
  const balances = await rewardBalances(d);
  const rules = await d.select().from(S.milestoneRules).where(ne(S.milestoneRules.kind, "evolution_threshold")).orderBy(asc(S.milestoneRules.sort));
  const events = await d.select().from(S.achievementEvents).where(achievementOnActiveChannel(S.achievementEvents.scopeKey, S.achievementEvents.channelId)).orderBy(desc(S.achievementEvents.achievedAt));
  const rws = await d.select().from(S.rewards).orderBy(desc(S.rewards.createdAt));
  const ledger = await d.select().from(S.rewardLedger).orderBy(desc(S.rewardLedger.createdAt)).limit(30);
  const best = await d.execute(sql`
    select coalesce(max(m.value), 0) as v from metric_snapshots m join publications p on p.id = m.publication_id join episodes e on e.id = p.episode_id
     where m.metric = 'views' and m.source in ('api','csv','manual') and not p.simulated and not e.is_demo and m.status <> 'revised'
       and ${onActiveChannel(sql`e.channel_id`)}`);
  return { balances, rules, events, rewards: rws, ledger, bestViews: Number((best.rows[0] as { v: number }).v) };
}

export async function worldView(channelId: string) {
  const d = db();
  const [cr] = await d.select().from(S.creations).where(eq(S.creations.channelId, channelId));
  const evs = await d.select().from(S.evolutions).where(eq(S.evolutions.channelId, channelId)).orderBy(asc(S.evolutions.toForm));
  const chs = await d.select().from(S.challenges).where(eq(S.challenges.channelId, channelId));
  const next = cr.form < 5 ? cr.form + 1 : null;
  const reqs = next ? await requirementsFor(d, channelId, next) : [];
  const ascendReqs = cr.ascended ? [] : await requirementsFor(d, channelId, 6);
  return { creation: cr, evolutions: evs, challenges: chs, next, reqs, ascendReqs, xp: await channelXp(d, channelId) };
}

/** The Costs screen: this month's spent vs budget for the studio and each active channel (with the paid-generation
 *  gate), the last six months for the studio or one channel, and the cost entries. Money is never hidden: an archived
 *  channel has no row or filter here, but its real costs still count in the studio total (the studio budget is a
 *  ceiling for everything spent) and its entries stay listed, marked archived and read-only. */
export async function costsView(channelSlug?: string) {
  const d = db();
  const s = await settings(d);
  const now = new Date();
  const month = localMonth(now, s.timezone), months = monthsBack(month, 6);
  const [chans, gone] = await Promise.all([activeChannels(d), archivedChannels(d)]);
  const focus = channelSlug ? chans.find((c) => c.slug === channelSlug) ?? null : null;
  const totals = await costTotals(d, months);
  const scopes = await Promise.all(chans.map(async (c) => ({ channel: c, sum: totals.scope(c.id, month), gate: await canUsePaidGeneration(d, c.id, 1, now) })));
  const entries = await costEntries(d, { channelId: focus?.id, limit: 80 });
  const eps = await d.select({ id: S.episodes.id, number: S.episodes.number, title: S.episodes.title, channelId: S.episodes.channelId }).from(S.episodes)
    .where(and(eq(S.episodes.isDemo, false), onActiveChannel(S.episodes.channelId))).orderBy(asc(S.episodes.number));
  return {
    tz: s.timezone, month, today: localDate(now, s.timezone), channels: chans, focus,
    archived: gone.map((c) => ({ id: c.id, name: plainName(c.name) })),
    studio: totals.scope(null, month), scopes,
    history: [...months].reverse().map((m) => totals.scope(focus?.id ?? null, m)),
    entries, episodes: eps, paidSwitch: s.paidGenerationEnabled, stopExternal: s.stopExternalActions,
  };
}
export type CostsView = Awaited<ReturnType<typeof costsView>>;

/** Settings → Notifications: whether push can work here, each device (no endpoint, no keys) and the latest events,
 *  with times already in the studio timezone. */
export async function notificationsView() {
  const d = db();
  const [s, status, devices, recent] = await Promise.all([settings(d), pushStatus(d), listDevices(d), recentPushEvents(d, 5)]);
  const at = (t: Date | null) => (t ? formatLocal(t, s.timezone, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "");
  return {
    status,
    devices: devices.map((x) => ({
      id: x.id, label: x.label, service: x.service, hash: x.endpointHash, added: formatLocal(x.createdAt, s.timezone, { month: "short", day: "numeric", year: "numeric" }),
      lastSuccess: at(x.lastSuccessAt), lastFailure: at(x.lastFailureAt), failures: x.failureCount, lastError: x.lastError,
    })),
    recent: recent.map((e) => ({ ...e, at: at(e.createdAt) })),
  };
}
export type NotificationsView = Awaited<ReturnType<typeof notificationsView>>;

/** The setup checklists: each active channel's, and the shared Instagram's and studio's (channel null). */
/** Settings → Archived channels: each archived channel, when, and how many of its (real) episodes are kept. */
export async function archivedChannelsView() {
  const d = db();
  const [s, chans] = await Promise.all([settings(d), archivedChannels(d)]);
  if (!chans.length) return [];
  const counts = await d.select({ channelId: S.episodes.channelId, n: sql<number>`count(*)::int` }).from(S.episodes)
    .where(and(eq(S.episodes.isDemo, false), inArray(S.episodes.channelId, chans.map((c) => c.id)))).groupBy(S.episodes.channelId);
  return chans.map((c) => ({
    id: c.id, name: plainName(c.name), color: c.color, colorInk: c.colorInk,
    archived: formatLocal(c.archivedAt!, s.timezone, { month: "short", day: "numeric", year: "numeric" }),
    episodes: counts.find((x) => x.channelId === c.id)?.n ?? 0,
  }));
}

export async function onboardingView() {
  const d = db();
  return d.select().from(S.onboarding).where(onActiveChannel(S.onboarding.channelId));
}


// ── the monitor wall ("/") and each monitor's extension ("/m/[slug]") ─────────────────────────────────────────

export type Task = Awaited<ReturnType<typeof loadTasks>>[number];
/** One post for one account: a planned publication, or (Instagram only) the next episode in rotation, not planned yet. */
export type PostItem = Omit<Task, "p"> & { p: Task["p"] | null };
export type Led = "ready" | "review" | "off";
export type CoverTone = "light" | "dark";
/** One Instagram slot. "missed": its time passed with nothing planned (no rotation episode is spent on it). */
export type IgSlot = { at: Date; item: PostItem | null; state: "posted" | "ready" | "not_ready" | "unplanned" | "missed" | "empty"; tone?: CoverTone };
export type MonitorCard = {
  slug: string; kind: "channel" | "instagram"; pos: RigPosition; href: string; name: string; label: string; color: string; colorInk: string;
  cover: string | null; coverTone?: CoverTone; status: string; led: Led; ledLabel: string; slots?: IgSlot[]; season?: SeasonProgress | null;
};

/** Each channel's current season from the database (real episodes only): the active series, else the first one not
 *  complete, else the last, never an archived (uploaded) one. A channel with no series yet gets its planned season
 *  (titles, no numbers), if it has one; a channel whose seasons are all archived shows none. */
async function currentSeasons(d: DB, chans: { id: string; slug: string }[]) {
  const arch = await workingSeasons(), shown = withHandArchived(arch);
  // a series whose seasons are all archived (uploaded, or moved to the Archived row by hand) is never the current one
  const hidden = new Set([...arch.seriesIds, ...[...new Set(arch.seasons.map((x) => x.seriesId))].filter((id) => arch.seasons.filter((x) => x.seriesId === id).every((x) => shown.seasonIds.has(x.id)))]);
  const all = await d.select().from(S.series).where(eq(S.series.isDemo, false)).orderBy(asc(S.series.sort), asc(S.series.createdAt));
  const ser = all.filter((x) => !hidden.has(x.id));
  const eps = await d.select({ seriesId: S.episodes.seriesId, state: S.episodes.state, title: S.episodes.title, seriesOrder: S.episodes.seriesOrder, number: S.episodes.number })
    .from(S.episodes).where(and(eq(S.episodes.isDemo, false), isNotNull(S.episodes.seriesId), onWorkingSeason(shown, S.episodes.seasonId)));
  return new Map(chans.map((c): [string, SeasonProgress | null] => {
    const mine = ser.filter((x) => x.channelId === c.id);
    if (!mine.length && all.some((x) => x.channelId === c.id)) return [c.slug, null];   // every season uploaded and archived
    // what's next to approve first: the season of the lowest-numbered episode waiting for review, else the active one
    const firstReview = eps.filter((e) => mine.some((x) => x.id === e.seriesId) && ["ready_for_review", "correction_needed"].includes(e.state)).sort((a, b) => a.number - b.number)[0];
    const reviewing = firstReview ? mine.find((x) => x.id === firstReview.seriesId) : undefined;
    const cur = reviewing ?? mine.find((x) => x.status === "active") ?? mine.find((x) => x.status !== "complete") ?? mine.at(-1);
    const plan = PLANNED_SEASONS[c.slug];
    const mineEps = cur ? eps.filter((e) => e.seriesId === cur.id) : [];
    if (cur && (mineEps.length || !plan)) return [c.slug, seasonProgress(cur.title, mineEps)];
    return [c.slug, plan ? plannedSeason(plan) : null];   // no season yet, or an empty series row: the plan, never counts
  }));
}

const POSTED = ["owner_reported", "scheduled_on_platform", "verified_published"];
const plainName = (name: string) => name.replace(/ \(name TBD\)$/, "");
const PLATFORM_NAME = { youtube: "YouTube", tiktok: "TikTok", instagram: "Instagram" } as const;
const INSTAGRAM_LOOK = { color: "#C9CED6", colorInk: "#E4E7EC", label: "INSTAGRAM" };   // neutral pale silver, not a channel colour

/** The account's official upload page: the saved link, a Studio link built from a verified YouTube id, or the generic one. */
export function uploadUrlFor(dest: Destination) {
  return dest.uploadUrl || (dest.platform === "youtube" && dest.platformAccountId ? youtubeStudioFor(dest.platformAccountId) : OFFICIAL[dest.platform].upload);
}

/** The picture for a post: the export's own cover when one is set, else the render's poster frame. */
export const coverOf = (t: Pick<PostItem, "x" | "version">) => t.x?.coverPath || t.version?.posterPath || null;

const mediaFile = (key: string) => { const abs = resolveMedia(key); return abs && fs.existsSync(abs) ? abs : null; };

/** The 480-px copy of a designed cover (scripts/covers.ts writes <name>-cover-480.jpg) for small pictures: the monitor
 *  strip, queue rows, Instagram tiles. Falls back to the full cover when the small one is missing or older. */
export function smallCover(key: string | null): string | null {
  if (!key || !/-cover\.jpg$/.test(key)) return key;
  const small = key.replace(/-cover\.jpg$/, "-cover-480.jpg"), a = mediaFile(small), b = mediaFile(key);
  return a && b && fs.statSync(a).mtimeMs >= fs.statSync(b).mtimeMs ? small : key;
}

/** An episode's one picture (owner, 10 Nov 2026): the designed 9:16 cover is both the cover and the thumbnail. The player's
 *  poster, the "Cover & thumbnail" button and the "Title & thumbnail" card all show this same file, so what you see is
 *  what you download. Every export of a render carries the same cover (the importer sets it), YouTube's first. */
export function episodeCover(f: { current: PostItem["version"] | null; exports: NonNullable<PostItem["x"]>[] }): string | null {
  if (!f.current) return null;
  return coverOf({ x: f.exports.find((x) => x.platform === "youtube") ?? f.exports[0] ?? null, version: f.current });
}

/** Whether a channel's covers are drawn on light paper (its theme.json tokens.bg luminance above 0.5): the wall dims those
 *  so a beige cover never outshines the night. Read once per channel. */
const tones = new Map<string, CoverTone>();
export function coverTone(slug: string): CoverTone {
  if (tones.has(slug)) return tones.get(slug)!;
  let tone: CoverTone = "dark";
  const dir = CHANNELS.find((c) => c.slug === slug)?.filmsPath;
  try {
    if (dir) {
      const theme = JSON.parse(fs.readFileSync(path.join(path.resolve(/* turbopackIgnore: true */ process.env.FILMS_REPO_ROOT || ".."), dir, "theme.json"), "utf8")) as { tokens?: { bg?: string } };
      const hex = (theme.tokens?.bg ?? "").replace("#", "");
      if (/^[0-9a-f]{6}$/i.test(hex)) {
        const lin = (i: number) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
        if (0.2126 * lin(0) + 0.7152 * lin(2) + 0.0722 * lin(4) > 0.5) tone = "light";
      }
    }
  } catch { /* no theme: treat as dark */ }
  tones.set(slug, tone);
  return tone;
}

/** The packaging winner's rendered thumbnail (packaging.json's thumbnailFile, in the folder `folderKey` names: an episode's
 *  out/, a compilation's folder), when it is on disk. */
export function packagingThumb(folderKey: string | null, p: Packaging | null | undefined): string | null {
  if (!folderKey || !p?.thumbnailFile) return null;
  const key = `${folderKey}/${p.thumbnailFile}`;
  return mediaFile(key) ? key : null;
}
/** A lesson's folder as a media key ("films:films/channels/x/compilations/vol01"), from its video. */
export const lessonFolder = (videoPath: string) => (/^films:.+\//.test(videoPath) ? videoPath.replace(/\/[^/]+$/, "") : null);

/** A ready post has a current (not superseded) render for its platform. No approval is needed to download or copy it. */
export const isReady = (t: Pick<PostItem, "x" | "version">) => !!t.x && !t.version?.superseded;

/** The current render's export for one platform, per episode (non-demo, active channels only; working seasons only
 *  unless `keepArchivedSeasons`, for the Instagram ledger's totals). */
async function currentExports(d: DB, platform: "youtube" | "tiktok" | "instagram", o: { channelIds?: string[]; keepArchivedSeasons?: boolean } = {}) {
  const { channelIds } = o;
  return d.select({ e: S.episodes, x: S.platformExports, version: S.versions }).from(S.platformExports)
    .innerJoin(S.versions, eq(S.versions.id, S.platformExports.versionId)).innerJoin(S.episodes, eq(S.episodes.id, S.versions.episodeId))
    .where(and(eq(S.platformExports.platform, platform), eq(S.versions.superseded, false), eq(S.episodes.isDemo, false), onActiveChannel(S.episodes.channelId),
      o.keepArchivedSeasons ? undefined : onWorkingSeason(await workingSeasons(), S.episodes.seasonId),
      channelIds ? inArray(S.episodes.channelId, channelIds.length ? channelIds : ["00000000-0000-0000-0000-000000000000"]) : undefined))
    .orderBy(asc(S.episodes.number));
}

/**
 * The shared Instagram's next episodes, in the order planning would take them: the channel after the last one placed
 * on Instagram, then round the channels, oldest unplaced episode first. Display only: this mirrors planDays
 * (src/domain/schedule.ts), which is what actually places posts and never puts an episode on Instagram twice.
 */
async function instagramRotation(d: DB, ig: Destination, limit: number): Promise<PostItem[]> {
  const chans = (await activeChannels(d)).filter((c) => !c.paused);
  const [last] = await d.select({ channelId: S.episodes.channelId }).from(S.publications).innerJoin(S.episodes, eq(S.episodes.id, S.publications.episodeId))
    .where(and(eq(S.publications.destinationId, ig.id), ne(S.publications.status, "cancelled"), onActiveChannel(S.episodes.channelId))).orderBy(desc(S.publications.scheduledFor)).limit(1);
  const placed = new Set((await d.select({ id: S.publications.episodeId }).from(S.publications).where(eq(S.publications.destinationId, ig.id))).map((r) => r.id));
  const rows = (await currentExports(d, "instagram")).filter((r) => !placed.has(r.e.id));
  const queues = new Map(chans.map((c) => [c.id, rows.filter((r) => r.e.channelId === c.id)]));
  const out: PostItem[] = [];
  let k = last ? chans.findIndex((c) => c.id === last.channelId) + 1 : 0;
  while (out.length < limit && [...queues.values()].some((q) => q.length)) {
    const ch = chans[((k % chans.length) + chans.length) % chans.length];
    const r = queues.get(ch.id)!.shift();
    if (r) out.push({ p: null, e: r.e, dest: ig, x: r.x, version: r.version, channel: ch, connected: false, approval: await currentApproval(d, r.x.id, ig.id) });
    k++;
  }
  return out;
}

/**
 * The Instagram slots that matter now (2 a day by default, studio_settings.instagram_daily), each with its post or the
 * next in rotation. A slot whose time has passed with nothing planned is "missed" and spends no rotation episode. Once
 * every slot today is over (nothing still open on it), tomorrow's slots are shown instead (day: "tomorrow").
 */
async function instagramToday(d: DB, ig: Destination | undefined, tz: string, today: string, now = new Date()) {
  if (!ig) return { slots: [] as IgSlot[], rotation: [] as PostItem[], day: "today" as "today" | "tomorrow" };
  const dayOf = async (date: string) => {
    const start = zonedTimeToUtc(date, "00:00", tz), end = zonedTimeToUtc(addDays(date, 1), "00:00", tz);
    const times = (await slotsForDate(d, date)).filter((s) => s.kind === "instagram").map((s) => s.at);
    // an archived (uploaded) season's post still fills a slot that has passed (it went up then), but no longer holds a
    // later one: planning treats that slot as free (planDays), so this shows the next in rotation there instead
    const arch = await workingSeasons();
    const tasks = (await loadTasks(d, and(eq(S.publications.destinationId, ig.id), ne(S.publications.status, "cancelled"), gte(S.publications.scheduledFor, start), lt(S.publications.scheduledFor, end)), { keepArchivedSeasons: true }))
      .filter((t) => !arch.episodeIds.has(t.e.id) || t.p.scheduledFor! < now);
    const at = [...new Set([...times, ...tasks.map((t) => t.p.scheduledFor!)].map((x) => +x))].sort((a, b) => a - b).map((x) => new Date(x));
    return { at, tasks, find: (when: Date) => tasks.find((x) => +x.p.scheduledFor! === +when) };
  };
  let day: "today" | "tomorrow" = "today";
  let cur = await dayOf(today);
  const stillOpen = (when: Date) => { const t = cur.find(when); return t ? !POSTED.includes(t.p.status) : when >= now; };
  if (cur.at.length && !cur.at.some(stillOpen)) { cur = await dayOf(addDays(today, 1)); day = "tomorrow"; }
  const rotation = await instagramRotation(d, ig, Math.max(4, cur.at.length));
  let next = 0;
  const slots: IgSlot[] = cur.at.map((when): IgSlot => {
    const t = cur.find(when);
    if (t) return { at: when, item: t, tone: coverTone(t.channel.slug), state: POSTED.includes(t.p.status) ? "posted" : isReady(t) ? "ready" : "not_ready" };
    if (when < now) return { at: when, item: null, state: "missed" };
    const cand = rotation[next++] ?? null;
    return { at: when, item: cand, tone: cand ? coverTone(cand.channel.slug) : undefined, state: cand ? "unplanned" : "empty" };
  });
  return { slots, rotation, day };
}

/** The monitors (one per active channel, and the shared Instagram's in the centre while Instagram is on; placed by
 *  rigLayout): each one's cover, one status line and its status light. With Instagram off there is no Instagram monitor
 *  and the channels fill the wall (rigLayout). */
export async function rigView() {
  const d = db();
  const s = await settings(d);
  const tz = s.timezone, today = localDate(new Date(), tz);
  const endOfToday = zonedTimeToUtc(addDays(today, 1), "00:00", tz);
  const chans = await activeChannels(d);
  const arch = await workingSeasons(), shown = withHandArchived(arch);
  // a season moved to the Archived row by hand is archived on the wall too: no cover, review count or post from it
  const onWall = (e: { seasonId: string | null }) => !e.seasonId || !shown.seasonIds.has(e.seasonId);
  const tasks = (await loadTasks(d, inArray(S.publications.status, [...OPEN_STATUSES]))).filter((t) => !t.e.isDemo && !t.p.simulated && onWall(t.e));
  const eps = await d.select({ id: S.episodes.id, channelId: S.episodes.channelId, state: S.episodes.state, number: S.episodes.number }).from(S.episodes)
    .where(and(eq(S.episodes.isDemo, false), onActiveChannel(S.episodes.channelId), onWorkingSeason(shown, S.episodes.seasonId)));
  const renders = [...await currentExports(d, "youtube"), ...await currentExports(d, "tiktok")].filter((r) => onWall(r.e));
  const when = (at: Date) => formatLocal(at, tz, at < endOfToday ? { hour: "numeric", minute: "2-digit" } : { weekday: "short", hour: "numeric", minute: "2-digit" });
  const seasons = await currentSeasons(d, chans);
  const layout = rigLayout(chans.map((c) => c.slug), INSTAGRAM_ON);

  const monitors: MonitorCard[] = chans.filter((c) => layout.has(c.slug)).map((c) => {
    const mine = tasks.filter((t) => t.channel.id === c.id && !t.dest.shared);
    const scheduled = mine.filter((t) => t.p.scheduledFor);
    const dueToday = scheduled.filter((t) => t.p.scheduledFor! < endOfToday);
    const chEps = eps.filter((e) => e.channelId === c.id);
    const toReview = chEps.filter((e) => ["ready_for_review", "correction_needed"].includes(e.state)).sort((a, b) => a.number - b.number);
    const next = scheduled[0] ?? null;
    // the screen shows what's next: a scheduled post, else the next episode to approve (lowest number first), else any open post
    const reviewRender = toReview.map((e) => renders.find((r) => r.e.id === e.id)).find(Boolean) ?? null;
    const anyRender = renders.find((r) => r.e.channelId === c.id);
    const cover = (next ? coverOf(next) : null) ?? (reviewRender ? coverOf(reviewRender) : null) ?? (mine[0] ? coverOf(mine[0]) : null) ?? (anyRender ? coverOf(anyRender) : null);
    // in production = past the idea stage; ideas are counted separately ("1 in script · 5 ideas")
    const inWork = chEps.filter((e) => e.state !== "idea"), ideas = chEps.length - inWork.length;
    const production = [
      inWork.length === 1 ? `1 in ${(STATE_LABEL[inWork[0].state] ?? inWork[0].state).toLowerCase()}` : inWork.length ? `${inWork.length} in production` : "",
      ideas ? `${ideas} idea${ideas === 1 ? "" : "s"}` : "",
    ].filter(Boolean).join(" · ");
    const done = arch.archived.filter((x) => x.channelId === c.id).at(-1);   // its latest season uploaded everywhere
    const status = next ? `Next: ${next.e.title} · ${PLATFORM_NAME[next.dest.platform]} ${when(next.p.scheduledFor!)}`
      : toReview.length ? `${toReview.length} to review`
      : mine.length ? `${mine.length} to schedule`
      : production || (done ? `${done.label} uploaded · all caught up` : "No episodes yet");
    const led: Led = dueToday.some(isReady) ? "ready" : toReview.length || dueToday.length ? "review" : "off";
    return {
      slug: c.slug, kind: "channel", pos: layout.get(c.slug)!, href: `/m/${c.slug}`, name: plainName(c.name), label: c.label, color: c.color, colorInk: c.colorInk, cover, coverTone: cover ? coverTone(c.slug) : undefined, status, led,
      season: seasons.get(c.slug) ?? null,
      ...(seasons.get(c.slug)?.planned && status === "No episodes yet" ? { status: seasonLine(seasons.get(c.slug)!) } : {}),
      ledLabel: led === "ready" ? "ready to post today" : led === "review" ? "needs review" : "nothing queued today",
    };
  });

  // the shared Instagram's monitor, in the centre, only while Instagram is on
  const instagram = INSTAGRAM_ON ? await instagramMonitor(d, s, today) : null;
  if (instagram) monitors.push(instagram.monitor);
  const reviewCount = eps.filter((e) => e.state === "ready_for_review").length;
  // built long videos (lessons) not recorded as uploaded on YouTube yet, newest season first ("S3" above "S2" above
  // "Vol 1"), and below them those recorded in the last 24 hours, so a mis-press can be undone right there; after that
  // they move to their channel's Published tab (src/domain/published.ts). The Home card's "Uploaded on YouTube" buttons.
  // No approval needed; working seasons only.
  const now = new Date();
  const lessonRows = (await d.select().from(S.lessons)
    .where(and(eq(S.lessons.isDemo, false), eq(S.lessons.isTestFixture, false), ne(S.lessons.videoPath, ""), onActiveChannel(S.lessons.channelId),
      or(ne(S.lessons.state, "published"), gte(S.lessons.reportedAt, new Date(now.getTime() - PUBLISHED_AFTER_MS))), lessonOnWorkingSeason(shown, S.lessons.id)))   // a season archived by hand: its long video leaves Home too
    .orderBy(desc(S.lessons.createdAt))).filter((l) => !lessonPublished(l, now));
  const seasonOf = lessonRows.length ? await lessonSeasons(d, lessonRows, await loadSeasonIndex(d, chans.map((c) => c.id))) : new Map<string, number | null>();
  const longs = lessonRows.map((lesson) => {
    const season = seasonOf.get(lesson.id) ?? null;
    return { lesson, channel: chans.find((c) => c.id === lesson.channelId)!, season, label: longVideoLabel(lesson.name, season) };
  }).filter((x) => !!x.channel);
  const longToUpload = longs.filter((x) => x.lesson.state !== "published").sort((a, b) => (b.season ?? 0) - (a.season ?? 0));   // stable: newest first within a season
  const longJustUploaded = longs.filter((x) => x.lesson.state === "published").sort((a, b) => (b.lesson.reportedAt?.getTime() ?? 0) - (a.lesson.reportedAt?.getTime() ?? 0));
  const longVideos = [...longToUpload, ...longJustUploaded];
  const unseenEvolutions = (await d.select({ channelId: S.evolutions.channelId }).from(S.evolutions).where(and(isNotNull(S.evolutions.evolvedAt), isNull(S.evolutions.seenAt))))
    .map((x) => chans.find((c) => c.id === x.channelId)).filter((c): c is Channel => !!c);
  const unseenAchievements = await d.select({ title: S.milestoneRules.title, demo: S.achievementEvents.isDemo }).from(S.achievementEvents)
    .innerJoin(S.milestoneRules, eq(S.milestoneRules.id, S.achievementEvents.ruleId))
    .where(and(isNull(S.achievementEvents.seenAt), achievementOnActiveChannel(S.achievementEvents.scopeKey, S.achievementEvents.channelId)));
  return {
    tz, today, monitors, reviewCount, longVideos, longToUpload, longJustUploaded, unseenEvolutions, unseenAchievements, dueToday: tasks.filter((t) => t.p.scheduledFor && t.p.scheduledFor < endOfToday).length,
    // Instagram slots still to plan (null while Instagram is off: no slots, nothing to plan)
    instagram: instagram ? { toPlan: s.globalPause ? 0 : instagram.unplanned, day: instagram.day } : null, paused: s.globalPause, stopExternal: s.stopExternalActions,
  };
}
export type RigView = Awaited<ReturnType<typeof rigView>>;

/** The shared Instagram's monitor for the wall (only while Instagram is on): today's slots, one status line and its light. */
async function instagramMonitor(d: DB, s: Awaited<ReturnType<typeof settings>>, today: string) {
  const [ig] = await d.select().from(S.destinations).where(and(eq(S.destinations.platform, "instagram"), eq(S.destinations.shared, true)));
  const { slots, day } = await instagramToday(d, ig, s.timezone, today);
  const posted = slots.filter((x) => x.state === "posted").length, ready = slots.filter((x) => x.state === "ready").length;
  const waiting = slots.filter((x) => x.state === "not_ready").length, unplanned = slots.filter((x) => x.state === "unplanned").length;
  const igStatus = !ig ? "Instagram isn't set up" : s.globalPause ? "Publishing is paused" : !slots.length ? "No Instagram slots today"
    : posted === slots.length ? `${day === "today" ? "Today" : "Tomorrow"}'s ${slots.length} posted`
    : ready ? `${ready} ready to post ${day}${posted ? ` · ${posted} posted` : ""}`
    : waiting ? `${waiting} ${waiting === 1 ? "has" : "have"} no render`
    : unplanned ? `Plan ${day}'s ${unplanned === 1 ? "post" : `${unplanned} posts`}` : "Nothing in rotation yet";
  const igLed: Led = ready ? "ready" : waiting ? "review" : "off";
  const monitor: MonitorCard = {
    slug: INSTAGRAM_SLUG, kind: "instagram", pos: "center", href: `/m/${INSTAGRAM_SLUG}`, name: "Instagram", ...INSTAGRAM_LOOK,
    cover: slots.map((x) => (x.item ? coverOf(x.item) : null)).find(Boolean) ?? null, status: igStatus, led: igLed,
    ledLabel: igLed === "ready" ? "ready to post today" : igLed === "review" ? "needs a render" : "nothing queued today", slots,
  };
  return { monitor, unplanned, day };
}

/** A channel's extension: its accounts' next posts, its queue, its series. */
export async function channelExtension(slug: string) {
  const d = db();
  const s = await settings(d);
  const c = await channelBySlug(slug);
  if (!c) return null;
  const dests = (await d.select().from(S.destinations).where(eq(S.destinations.channelId, c.id))).filter((x) => platformActive(x.platform))
    .sort((a, b) => ["youtube", "tiktok"].indexOf(a.platform) - ["youtube", "tiktok"].indexOf(b.platform));
  // the shared Instagram's block only while Instagram is on (INSTAGRAM_ON): off, the channel shows its YouTube and TikTok
  const [ig] = INSTAGRAM_ON ? await d.select().from(S.destinations).where(and(eq(S.destinations.platform, "instagram"), eq(S.destinations.shared, true))) : [];
  // an uploaded (archived) season leaves the seasons, episodes and long videos here for Library → Archived seasons
  const arch = await workingSeasons();
  // a season moved to the Archived row by hand (season-nav.ts) asks for no posts on this screen: its Ready to post and Queue entries are left out
  const handArchived = navArchivedSeasonIds(arch.seasons.filter((x) => x.channelId === c.id));
  const tasks = (await loadTasks(d, and(inArray(S.publications.status, [...OPEN_STATUSES]), eq(S.episodes.channelId, c.id), demoFilter(s.showDemo, S.episodes.isDemo))))
    .filter((t) => !t.p.simulated && !(t.e.seasonId && handArchived.has(t.e.seasonId)));
  // the channel's own YouTube and TikTok, then (while Instagram is on) the shared Instagram's next post from this channel, side by side
  const accounts = [...dests, ...(ig ? [ig] : [])].map((dest) => ({ dest, uploadUrl: uploadUrlFor(dest), next: (tasks.find((t) => t.dest.id === dest.id) ?? null) as PostItem | null }));
  // when nothing is planned for Instagram from this channel: its oldest episode not yet on Instagram, caption ready to copy
  const igPubs = ig ? await d.select({ episodeId: S.publications.episodeId }).from(S.publications).where(eq(S.publications.destinationId, ig.id)) : [];
  const igNext = ig ? (await currentExports(d, "instagram", { channelIds: [c.id] })).find((r) => !igPubs.some((p) => p.episodeId === r.e.id)) ?? null : null;
  const eps = (await episodesFor(c.id, s.showDemo)).filter((e) => !inArchivedSeason(arch, e));
  const ser = await d.select().from(S.series).where(and(eq(S.series.channelId, c.id), demoFilter(s.showDemo, S.series.isDemo), seriesOnWorkingSeason(arch, S.series.id))).orderBy(asc(S.series.sort));
  const series = ser.map((x) => ({ series: x, episodes: eps.filter((e) => e.seriesId === x.id).sort((a, b) => (a.seriesOrder ?? a.number) - (b.seriesOrder ?? b.number)) }));
  const loose = eps.filter((e) => !e.seriesId || !ser.some((x) => x.id === e.seriesId));
  // the channel's long videos (lessons) for YouTube: built ones first, newest first; one being built shows as such
  const lessonRows = await d.select().from(S.lessons)
    .where(and(eq(S.lessons.channelId, c.id), eq(S.lessons.isTestFixture, false), demoFilter(s.showDemo, S.lessons.isDemo), lessonOnWorkingSeason(arch, S.lessons.id)))
    .orderBy(desc(S.lessons.createdAt));
  const parts = lessonRows.length ? await d.select({ lessonId: S.lessonEpisodes.lessonId, title: S.episodes.title, position: S.lessonEpisodes.position })
    .from(S.lessonEpisodes).innerJoin(S.episodes, eq(S.episodes.id, S.lessonEpisodes.episodeId))
    .where(inArray(S.lessonEpisodes.lessonId, lessonRows.map((l) => l.id))).orderBy(asc(S.lessonEpisodes.position)) : [];
  const longVideos = lessonRows.map((l) => ({
    lesson: l, episodes: parts.filter((x) => x.lessonId === l.id).map((x) => x.title),
    packThumb: packagingThumb(lessonFolder(l.videoPath), l.packaging),
  }));
  const season = (await currentSeasons(d, [c])).get(c.slug) ?? null;
  // the season rows at the top of the screen (src/domain/season-nav.ts): uploaded episodes leave them, finished seasons move to the Archived row
  const pubRows = eps.length ? await d.select({ episodeId: S.publications.episodeId, platform: S.destinations.platform, status: S.publications.status, simulated: S.publications.simulated })
    .from(S.publications).innerJoin(S.destinations, eq(S.destinations.id, S.publications.destinationId)).where(inArray(S.publications.episodeId, eps.map((e) => e.id))) : [];
  const uploadedIds = new Set(eps.filter((e) => episodeUploaded(pubRows.filter((p) => p.episodeId === e.id))).map((e) => e.id));
  const nav = buildNav({ slug: c.slug, series, loose, seasons: arch.seasons.filter((x) => x.channelId === c.id), archived: arch.archived.filter((x) => x.channelId === c.id), uploadedIds });
  return {
    tz: s.timezone, stopExternal: s.stopExternalActions, paused: s.globalPause || c.paused, channel: c, accounts, longVideos, season, nav,
    upcoming: tasks.filter((t) => !accounts.some((a) => a.next?.p?.id === t.p.id)).slice(0, 16), igAccount: ig ?? null,
    igNext: igNext ? { e: igNext.e, x: igNext.x } : null,
    series, loose, reviewCount: eps.filter((e) => !e.isDemo && ["ready_for_review", "correction_needed"].includes(e.state)).length,
    archived: arch.archived.filter((x) => x.channelId === c.id),
  };
}

/** The shared Instagram's extension: today's slots, the rotation across series, and the never-repeats ledger. */
export async function instagramExtension() {
  const d = db();
  const s = await settings(d);
  const tz = s.timezone, today = localDate(new Date(), tz);
  const [ig] = await d.select().from(S.destinations).where(and(eq(S.destinations.platform, "instagram"), eq(S.destinations.shared, true)));
  const chans = await activeChannels(d);
  const { slots, rotation, day } = await instagramToday(d, ig, tz, today);
  const upcoming = ig ? (await loadTasks(d, and(eq(S.publications.destinationId, ig.id), inArray(S.publications.status, [...OPEN_STATUSES]), gte(S.publications.scheduledFor, zonedTimeToUtc(addDays(today, 1), "00:00", tz))))).slice(0, 14) : [];
  const pubs = ig ? await d.select({ episodeId: S.publications.episodeId, status: S.publications.status }).from(S.publications).where(eq(S.publications.destinationId, ig.id)) : [];
  const exportsIg = await currentExports(d, "instagram", { keepArchivedSeasons: true });   // the ledger counts every season
  const archivedEps = (await workingSeasons()).episodeIds;
  const eps = await d.select({ id: S.episodes.id, channelId: S.episodes.channelId }).from(S.episodes).where(and(eq(S.episodes.isDemo, false), onActiveChannel(S.episodes.channelId)));
  const ledger = chans.map((c) => {
    const ready = exportsIg.filter((r) => r.e.channelId === c.id);
    const statusOf = (id: string) => pubs.filter((p) => p.episodeId === id).map((p) => p.status);
    const posted = ready.filter((r) => statusOf(r.e.id).some((st) => POSTED.includes(st))).length;
    const planned = ready.filter((r) => !statusOf(r.e.id).some((st) => POSTED.includes(st)) && statusOf(r.e.id).some((st) => (OPEN_STATUSES as readonly string[]).includes(st))).length;
    const never = ready.filter((r) => !statusOf(r.e.id).length).length;
    return { channel: c, name: plainName(c.name), episodes: eps.filter((e) => e.channelId === c.id).length, ready: ready.length, posted, planned, never };
  });
  const sum = (k: "ready" | "posted" | "planned" | "never" | "episodes") => ledger.reduce((a, r) => a + r[k], 0);
  return {
    tz, today, ig: ig ?? null, uploadUrl: ig ? uploadUrlFor(ig) : OFFICIAL.instagram.upload, daily: s.instagramDaily, paused: s.globalPause, stopExternal: s.stopExternalActions,
    slots, day, rotation: rotation.filter((r) => !slots.some((x) => x.item?.e.id === r.e.id)), upcoming, ledger,
    // every Instagram-ready episode per channel, with its exact caption and hashtags, for copying straight into Instagram
    captions: chans.map((c) => ({
      channel: c,
      items: exportsIg.filter((r) => r.e.channelId === c.id && !archivedEps.has(r.e.id)).map((r) => ({
        e: r.e, x: r.x,
        state: pubs.some((p) => p.episodeId === r.e.id && POSTED.includes(p.status)) ? "posted" as const
          : pubs.some((p) => p.episodeId === r.e.id && (OPEN_STATUSES as readonly string[]).includes(p.status)) ? "planned" as const : "not_yet" as const,
      })),
    })).filter((g) => g.items.length),
    totals: { episodes: sum("episodes"), ready: sum("ready"), posted: sum("posted"), planned: sum("planned"), never: sum("never") },
  };
}

/** The library: every finished video, per channel, to download at full quality. An episode's current (not superseded)
 *  render with its covers and file size; a channel's built long videos. Demo rows only when demo data is shown. An
 *  uploaded (archived) season is not in the main list: `archived` lists it per channel (Library → Archived seasons). */
export async function libraryView() {
  const d = db();
  const s = await settings(d);
  const chans = await activeChannels(d);
  const arch = await workingSeasons();
  const rows = await d.select({ e: S.episodes, v: S.versions }).from(S.versions).innerJoin(S.episodes, eq(S.episodes.id, S.versions.episodeId))
    .where(and(eq(S.versions.superseded, false), demoFilter(s.showDemo, S.episodes.isDemo), onActiveChannel(S.episodes.channelId), onWorkingSeason(arch, S.episodes.seasonId))).orderBy(asc(S.episodes.number));
  const xs = rows.length ? await d.select({ versionId: S.platformExports.versionId, platform: S.platformExports.platform, coverPath: S.platformExports.coverPath, filePath: S.platformExports.filePath })
    .from(S.platformExports).where(inArray(S.platformExports.versionId, rows.map((r) => r.v.id))) : [];
  const covers = xs.filter((x) => x.coverPath);
  const lessons = await d.select().from(S.lessons)
    .where(and(eq(S.lessons.isTestFixture, false), ne(S.lessons.videoPath, ""), demoFilter(s.showDemo, S.lessons.isDemo), onActiveChannel(S.lessons.channelId),
      lessonOnWorkingSeason(arch, S.lessons.id))).orderBy(asc(S.lessons.createdAt));
  const bytes = (key: string) => { const f = mediaFile(key); return f ? fs.statSync(f).size : 0; };
  // download names say which is which: skin-sense-004-1080p.mp4 (TikTok, Instagram), skin-sense-004-1440p.mp4 (YouTube)
  const resolutionName = (key: string, res: string) => path.basename(key).replace(/-9x16(?:-youtube)?\.mp4$/, `-${res}.mp4`);
  const sibling = (cover: string | null, suffix: string) => {
    if (!cover || !/-cover\.jpg$/.test(cover)) return null;
    const k = cover.replace(/-cover\.jpg$/, suffix);
    return mediaFile(k) ? k : null;
  };
  const channels = chans.map((c) => {
    const episodes = rows.filter((r) => r.e.channelId === c.id).map(({ e, v }) => {
      const cover = covers.find((x) => x.versionId === v.id)?.coverPath || v.posterPath || null;
      const ytFile = xs.find((x) => x.versionId === v.id && x.platform === "youtube")?.filePath;
      const cleared = !!e.videoClearedAt;   // erased from the server after posting: the cover and captions stay
      const youtube = !cleared && ytFile && ytFile !== v.videoPath ? { path: ytFile, fileName: resolutionName(ytFile, "1440p"), bytes: bytes(ytFile) } : null;   // the 1440p version
      return { youtube, cleared,
        id: e.id, number: e.number, title: e.title, isDemo: e.isDemo, hasSrt: !!e.captionsSrt, videoPath: v.videoPath, fileName: resolutionName(v.videoPath, "1080p"),
        durationS: v.durationS, width: v.width, height: v.height, bytes: bytes(v.videoPath), cover, small: smallCover(cover),
      };
    });
    const longs = lessons.filter((l) => l.channelId === c.id).map((l) => ({
      id: l.id, name: l.name, title: l.title, isDemo: l.isDemo, isTestFixture: l.isTestFixture, videoPath: l.videoPath, thumbnailPath: l.thumbnailPath, bytes: bytes(l.videoPath),
      state: l.state, reportedAt: l.reportedAt,
      durationS: (l.qa as { dur?: number } | null)?.dur ?? null,
    }));
    return { channel: c, episodes, longs };
  });
  const all = channels.flatMap((c) => [...c.episodes, ...c.longs]);
  const archived = archivedByChannel(arch, chans, s.showDemo);
  return { channels, count: all.length, bytes: all.reduce((n, x) => n + x.bytes, 0), archived, tz: s.timezone };
}

/** Library → Archived seasons: each active channel's archived seasons, in studio order (demo rows only when shown). */
function archivedByChannel(a: SeasonArchive, chans: Channel[], showDemo: boolean) {
  return chans.map((channel) => ({
    channel,
    seasons: a.archived.filter((x) => x.channelId === channel.id).map((x): ArchivedSeason => ({
      ...x, episodeList: x.episodeList.filter((e) => showDemo || !e.isDemo), lessonList: x.lessonList.filter((l) => showDemo || !l.isDemo),
    })),
  })).filter((g) => g.seasons.length);
}
export type ArchivedSeasonsByChannel = ReturnType<typeof archivedByChannel>;
