import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db/client";
import * as S from "@/db/schema";
import { channelBySlug, episodesFor, lessonFolder, packagingThumb, studio, workingSeasons, worldView } from "@/lib/data";
import { Creation } from "@/creations/Creation";
import { CREATIONS } from "@/creations/meta";
import type { CreationKey, Form } from "@/creations/types";
import { count, moneyIn, PAID_GEN, PLATFORM_LABEL, PROVENANCE_LABEL, STATE_LABEL, stateTone, topicStyle } from "@/lib/format";
import { saveChannel, setSeasonNavArchived } from "@/app/actions";
import { ActionForm } from "@/components/ActionForm";
import { Lessons } from "@/components/Lessons";
import { availableForLesson } from "@/domain/lessons";
import { demoFilter } from "@/domain/demo";
import { canUsePaidGeneration, costTotals } from "@/domain/costs";
import { formatLocal, localMonth } from "@/domain/time";
import { ScrollTabs } from "@/components/ScrollTabs";
import { ArchivedNote } from "@/components/ArchivedSeasons";
import { inArchivedSeason, lessonOnWorkingSeason, seasonStateOfSeries, seriesOnWorkingSeason } from "@/domain/season-archive";
import { episodePublishedState, episodeSeason, lessonPublishedState, lessonSeason, loadSeasonIndex, longVideoLabel, publishedPubs, seasonTag } from "@/domain/published";
import { INSTAGRAM_ON, UPLOADED_WHERE } from "@/domain/publications";

const TABS = [["overview", "Overview"], ["published", "Published"], ["episodes", "Episodes"], ["lessons", "Lessons"], ["series", "Series"], ["accounts", "Accounts"], ["editorial", "Editorial"]] as const;

/** "S3 · E1" (when the episode is in a season) ahead of "No. 013": small and muted; on a phone it wraps above the title. */
function EpisodeNo({ tag, number }: { tag: string | null; number: number }) {
  return <>{tag ? <><span className="num faint ep-season">{tag}</span>{" "}</> : null}<span className="num faint">No. {String(number).padStart(3, "0")}</span></>;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const c = await channelBySlug((await params).slug);
  return { title: c?.name.replace(/ \(name TBD\)$/, "") ?? "Channel" };
}

export default async function ChannelPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ tab?: string }> }) {
  const [{ slug }, { tab = "overview" }] = await Promise.all([params, searchParams]);
  const c = await channelBySlug(slug);
  if (!c) notFound();
  const [s, a] = await Promise.all([studio(), workingSeasons()]);
  const month = localMonth(new Date(), s.timezone);
  // an uploaded (archived) season leaves the episode, season and lesson lists for Library → Archived seasons
  const [allEps, w, dests, ser, lessonRows, available, costs, gate] = await Promise.all([
    episodesFor(c.id, s.showDemo), worldView(c.id),
    db().select().from(S.destinations).where(eq(S.destinations.channelId, c.id)),
    db().select().from(S.series).where(and(eq(S.series.channelId, c.id), demoFilter(s.showDemo, S.series.isDemo), seriesOnWorkingSeason(a, S.series.id))).orderBy(asc(S.series.sort)),
    db().select().from(S.lessons).where(and(eq(S.lessons.channelId, c.id), eq(S.lessons.isTestFixture, false), demoFilter(s.showDemo, S.lessons.isDemo), lessonOnWorkingSeason(a, S.lessons.id))).orderBy(desc(S.lessons.createdAt)),
    availableForLesson(db(), c.id),
    costTotals(db(), [month]), canUsePaidGeneration(db(), c.id, 1),
  ]);
  const eps = allEps.filter((e) => !inArchivedSeason(a, e));
  // Published (src/domain/published.ts): an episode on every platform in use, or 24 h past its first Uploaded press, leaves
  // the Episodes tab for Published; a long video 24 h after its press. Worked out now, from the report times.
  const now = new Date();
  const [pubRows, seasonIdx] = await Promise.all([publishedPubs(db(), eps.map((e) => e.id)), loadSeasonIndex(db(), [c.id])]);
  const pubState = new Map(eps.map((e) => [e.id, episodePublishedState(pubRows.filter((p) => p.episodeId === e.id), now)]));
  const working = eps.filter((e) => !pubState.get(e.id)!.done);
  const tagOf = (e: { seasonId: string | null; seriesId: string | null; seriesOrder: number | null }) => seasonTag(episodeSeason(e, seasonIdx), e.seriesOrder);
  const archived = a.archived.filter((x) => x.channelId === c.id);
  const real = allEps.filter((e) => !e.isDemo);   // the overview's counts: every real episode (archived seasons too), never demo
  const spend = costs.scope(c.id, month);
  const lessonParts = lessonRows.length ? (await db().select({ le: S.lessonEpisodes, episode: S.episodes }).from(S.lessonEpisodes).innerJoin(S.episodes, eq(S.episodes.id, S.lessonEpisodes.episodeId))
    .where(inArray(S.lessonEpisodes.lessonId, lessonRows.map((l) => l.id)))).map((r) => ({ ...r.le, episode: r.episode })) : [];
  const key = w.creation.creationKey as CreationKey, meta = CREATIONS[key];
  const name = c.name.replace(/ \(name TBD\)$/, "");
  const pct = (w.xp.xp - w.xp.levelStart) / Math.max(1, w.xp.next - w.xp.levelStart);
  const firstOpen = w.reqs.find((r) => !r.met);
  const day = (at: Date | null) => (at ? formatLocal(at, s.timezone, { month: "short", day: "numeric" }) : "");
  // the Published list: episodes and long videos together, newest first (by the first upload)
  const published = [
    ...eps.flatMap((e) => {
      const st = pubState.get(e.id)!;
      return st.done ? [{ kind: "episode" as const, id: e.id, at: st.firstAt, number: e.number, e, st }] : [];
    }),
    ...lessonRows.flatMap((l) => {
      const st = lessonPublishedState(l, now);
      if (!st.done || l.isDemo) return [];
      const season = lessonSeason(l, lessonParts.filter((p) => p.lessonId === l.id).map((p) => p.episode), seasonIdx);
      return [{ kind: "long" as const, id: l.id, at: st.at, number: 0, l, label: longVideoLabel(l.name, season) }];
    }),
  ].sort((x, y) => (y.at?.getTime() ?? 0) - (x.at?.getTime() ?? 0) || y.number - x.number);
  return (
    <div style={topicStyle(c)}>
      <div className="kicker" style={{ color: "var(--topic-ink)" }}>{c.label}{c.nameProvisional ? " · working name" : ""}</div>
      <h1>{name}</h1>
      <p className="lede">{c.tagline}</p>
      <ScrollTabs label="Channel sections" current={tab}>
        {TABS.map(([k, label]) => <Link key={k} href={`/channels/${slug}?tab=${k}`} aria-current={tab === k ? "page" : undefined}>{label}</Link>)}
      </ScrollTabs>

      {tab === "overview" ? (
        <div className="grid2">
          <Link href={`/evolution/${slug}`} className="card topic stack-sm" style={{ textDecoration: "none", justifyItems: "center", textAlign: "center" }}>
            <Creation creation={key} form={w.creation.form as Form} branch={(w.creation.branch as "a" | "b" | null) ?? null} ascended={w.creation.ascended} size={240} motion={s.lowPowerArt ? "static" : "full"} />
            <div className="h2" style={{ margin: 0 }}>{meta.forms[w.creation.form - 1]}</div>
            <div className="muted">{meta.name} · form {w.creation.form} of 5{w.creation.ascended ? " · ascended" : ""}</div>
            <div className="bar" style={{ width: "100%" }}><i style={{ width: `${Math.round(pct * 100)}%` }} /></div>
            <div className="num">Level {w.xp.level} · {count(w.xp.xp)} XP</div>
          </Link>
          <div className="stack">
            <div className="card stack-sm">
              <div className="kicker">Next for {meta.name}</div>
              {w.next ? (
                <>
                  <h3>Form {w.next}: {meta.forms[w.next - 1]}</h3>
                  <ul style={{ margin: 0, paddingLeft: 18 }}>{w.reqs.map((r) => <li key={r.label}>{r.met ? "✓ " : ""}{r.label} <span className="faint">({r.detail})</span></li>)}</ul>
                  {firstOpen?.action ? <p className="muted" style={{ margin: 0 }}>Next step: {firstOpen.action}.</p> : null}
                </>
              ) : <p className="muted">Every form earned.</p>}
              <Link href={`/evolution/${slug}`} className="btn ghost small" style={{ justifySelf: "start" }}>Evolution and challenges</Link>
            </div>
            <div className="card stack-sm">
              <div className="kicker">Episodes</div>
              <div className="row">{Object.entries(real.reduce<Record<string, number>>((a, e) => ({ ...a, [e.state]: (a[e.state] ?? 0) + 1 }), {})).map(([st, n]) => <span key={st} className={`chip ${stateTone(st)}`}>{n} {STATE_LABEL[st].toLowerCase()}</span>)}</div>
              <Link href={`/channels/${slug}?tab=episodes`} className="btn ghost small" style={{ justifySelf: "start" }}>All episodes</Link>
            </div>
            <div className="card stack-sm budget-card">
              <div className="kicker">Production budget · this month</div>
              {spend.budget ? (
                <>
                  <div className="num">{moneyIn(spend.spentCents, spend.currency)} <span className="faint">of {moneyIn(spend.budget.capCents, spend.currency)} · {spend.overCents ? `over by ${moneyIn(spend.overCents, spend.currency)}` : `${moneyIn(spend.remainingCents, spend.currency)} left`}</span></div>
                  <div className={`bar${spend.overCents ? " over" : ""}`}><i style={{ width: `${spend.budget.capCents ? Math.min(100, (spend.spentCents / spend.budget.capCents) * 100) : 100}%` }} /></div>
                </>
              ) : <p className="muted" style={{ margin: 0 }}>No production budget{spend.spentCents ? ` · ${moneyIn(spend.spentCents, spend.currency)} spent` : ""}. Paid generation stays off without one.</p>}
              <span className={`chip ${PAID_GEN[gate.code].tone}`} title={gate.reason}>{PAID_GEN[gate.code].label}</span>
              {PAID_GEN[gate.code].detail ? <span className="faint" style={{ fontSize: 13 }}>{gate.reason}</span> : null}
              <Link href={`/costs?channel=${slug}`} className="btn ghost small" style={{ justifySelf: "start" }}>Costs and budget</Link>
            </div>
          </div>
        </div>
      ) : null}

      {tab === "published" ? (
        <div className="card">
          <ul className="list" style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {published.map((x) => x.kind === "episode" ? (
              <li key={x.id} className="row spread ep-row published-row">
                <Link href={`/episodes/${x.id}`} style={{ textDecoration: "none" }}><EpisodeNo tag={tagOf(x.e)} number={x.e.number} /> <b>{x.e.title}</b></Link>
                <span className="row published-marks">
                  {x.st.platforms.map((p) => (
                    <span key={p.platform} className={`chip${p.uploaded ? " good" : ""}`}>{PLATFORM_LABEL[p.platform]}{p.uploaded ? (p.at ? ` · ${day(p.at)}` : " · uploaded") : " · not marked"}</span>
                  ))}
                </span>
              </li>
            ) : (
              <li key={x.id} className="row spread ep-row published-row">
                <Link href={`/channels/${slug}?tab=lessons#lesson-${x.id}`} style={{ textDecoration: "none" }}><span className="num faint ep-season">{x.label}</span> <span className="num faint">Long video</span> <b>{x.l.title}</b></Link>
                <span className="row published-marks"><span className="chip good">YouTube{x.at ? ` · ${day(x.at)}` : " · uploaded"}</span></span>
              </li>
            ))}
          </ul>
          {!published.length ? <p className="muted">Nothing published yet.</p> : null}
          <p className="faint published-note">An episode moves here once it is marked uploaded on {UPLOADED_WHERE}, or 24 hours after its first Uploaded press; a long video 24 hours after its button. Undo brings it back to its tab.</p>
          <ArchivedNote slug={slug} seasons={archived} />
        </div>
      ) : null}

      {tab === "episodes" ? (
        <div className="card">
          <ul className="list" style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {working.map((e) => (
              <li key={e.id} className="row spread ep-row">
                <Link href={`/episodes/${e.id}`} style={{ textDecoration: "none" }}><EpisodeNo tag={tagOf(e)} number={e.number} /> <b>{e.title}</b>{e.isDemo ? <> <span className="demo-tag">DEMO</span></> : null}</Link>
                <span className={`chip ${stateTone(e.state)}`}>{STATE_LABEL[e.state]}</span>
              </li>
            ))}
          </ul>
          {!working.length ? <p className="muted">{eps.length ? <>Every episode is published: see <Link href={`/channels/${slug}?tab=published`}>Published</Link>.</> : archived.length ? "Nothing in the working seasons." : "No episodes yet."}</p> : null}
          <ArchivedNote slug={slug} seasons={archived} />
        </div>
      ) : null}

      {tab === "lessons" ? (
        <>
          <Lessons channelId={c.id} channelName={name} ytHandle={dests.find((d) => d.platform === "youtube")?.handle ?? ""} lessons={lessonRows} parts={lessonParts} available={available} tz={s.timezone}
            packThumbs={Object.fromEntries(lessonRows.map((l) => [l.id, packagingThumb(lessonFolder(l.videoPath), l.packaging)]))} />
          <ArchivedNote slug={slug} seasons={archived.filter((x) => x.lessonList.length)} />
        </>
      ) : null}

      {tab === "series" ? (
        <div className="stack">
          {ser.map((x) => {
            const parts = eps.filter((e) => e.seriesId === x.id);
            const done = parts.filter((e) => !e.isDemo && ["published", "analytics"].includes(e.state)).length;
            // how far this season is from Archived seasons: every episode on every Uploaded button in use, its long video uploaded
            const st = seasonStateOfSeries(a, x.id);
            const left = st?.longVideosLeft ?? [];
            return (
              <div key={x.id} className="card topic stack-sm">
                <div className="row spread"><h3 style={{ margin: 0 }}>{x.title}{x.isDemo ? <> <span className="demo-tag">DEMO</span></> : null}</h3><span className="chip">{x.status}</span></div>
                <p className="muted" style={{ margin: 0 }}>{x.objective}</p>
                <div className="bar"><i style={{ width: `${(done / Math.max(1, s.lessonBundleSize)) * 100}%` }} /></div>
                <div className="faint num">{done}/{s.lessonBundleSize} published · the lesson is built from all {s.lessonBundleSize}</div>
                {st?.episodes ? (
                  <div className="faint">{st.uploaded === st.episodes && left.length
                    ? <>Every episode is uploaded. Press &ldquo;Uploaded on YouTube&rdquo; for the long video {left.map((l) => `“${l.title}”`).join(", ")} in <Link href={`/channels/${slug}?tab=lessons`}>Lessons</Link> and this season moves to Archived seasons.</>
                    : <>{st.uploaded} of {st.episodes} episodes uploaded on {UPLOADED_WHERE}. Once all are{left.length ? `, and ${left.length === 1 ? "its long video" : "its long videos"} too` : ""}, this season moves to Archived seasons.</>}</div>
                ) : null}
                {st ? (
                  <div className="row spread">
                    <span className="faint">{st.navArchivedAt ? "Moved to the Archived row of the season navigation by hand; its episodes are unchanged." : "Shown in the season rows of the channel screen."}</span>
                    <ActionForm action={setSeasonNavArchived} className="row" submit={st.navArchivedAt ? "Show in the season rows again" : "Move to the Archived row"} submitClass="btn ghost small"
                      confirm={st.navArchivedAt ? undefined : `Move ${st.label} to the Archived row? Only the season navigation changes: its episodes, uploads and posts stay exactly as they are.`}>
                      <input type="hidden" name="seasonId" value={st.id} />
                      <input type="hidden" name="restore" value={st.navArchivedAt ? "1" : "0"} />
                    </ActionForm>
                  </div>
                ) : null}
                <ol style={{ margin: 0, paddingLeft: 20 }}>{parts.sort((a, b) => (a.seriesOrder ?? 0) - (b.seriesOrder ?? 0)).map((e) => <li key={e.id}><Link href={`/episodes/${e.id}`}>{e.title}</Link>{e.isDemo ? <> <span className="demo-tag">DEMO</span></> : null} <span className="faint">· {STATE_LABEL[e.state]}</span></li>)}</ol>
              </div>
            );
          })}
          {!ser.length ? <p className="muted">{archived.length ? "No season in progress." : "No series yet."}</p> : null}
          <ArchivedNote slug={slug} seasons={archived} />
        </div>
      ) : null}

      {tab === "accounts" ? (
        <div className="grid2">
          {dests.map((d) => (
            <div key={d.id} className="card stack-sm">
              <div className="kicker">{PLATFORM_LABEL[d.platform]}</div>
              <div className="h2" style={{ margin: 0 }}>{d.handle || <span className="muted">Not set up</span>}</div>
              <span className={`chip ${d.provenance === "owner_confirmed" ? "good" : d.provenance === "unset" ? "warn" : ""}`} style={{ justifySelf: "start" }}>{PROVENANCE_LABEL[d.provenance]}</span>
              <Link href={`/connections#dest-${d.id}`} className="btn ghost small" style={{ justifySelf: "start" }}>Edit in Accounts</Link>
            </div>
          ))}
          {INSTAGRAM_ON ? <div className="card flat note-row"><p className="muted">Instagram is one account shared by every channel: set it up in Accounts.</p><Link href="/connections" className="btn ghost small">Accounts</Link></div> : null}
        </div>
      ) : null}

      {tab === "editorial" ? (
        <div className="grid2">
          <div className="card stack-sm">
            {([["Audience", c.editorial.audience], ["Tone", c.editorial.tone], ["Visual grammar", c.editorial.visualGrammar], ["Claim standards", c.editorial.claimStandards]] as const).map(([k, v]) => (
              <div key={k}><div className="kicker">{k}</div><p style={{ margin: "4px 0 10px" }}>{v}</p></div>
            ))}
            <div className="kicker">Avoid</div>
            <ul style={{ margin: 0, paddingLeft: 18 }}>{c.editorial.avoid.map((a) => <li key={a}>{a}</li>)}</ul>
            <div className="kicker" style={{ marginTop: 10 }}>Narrator</div>
            <p style={{ margin: 0 }}>{c.voice.narrator} <span className="faint">({c.voice.provider})</span></p>
          </div>
          <ActionForm action={saveChannel} className="card stack-sm" submit="Save" submitClass="btn">
            <input type="hidden" name="channelId" value={c.id} />
            <label className="field">Channel name <input name="name" defaultValue={c.name} required /></label>
            <label className="check"><input type="checkbox" name="final" defaultChecked={!c.nameProvisional} /> <span>This name is final</span></label>
            <label className="field">Tagline <input name="tagline" defaultValue={c.tagline} /></label>
            <label className="field">Automation
              <select name="automationMode" defaultValue={c.automationMode}>
                <option value="draft">Draft: nothing moves without you</option>
                <option value="approved">Approved: plan approved episodes automatically</option>
                <option value="autopilot" disabled>Autopilot (needs a verified integration)</option>
              </select>
            </label>
            <label className="check"><input type="checkbox" name="paused" defaultChecked={c.paused} /> <span>Pause this channel (nothing is planned)</span></label>
          </ActionForm>
        </div>
      ) : null}
    </div>
  );
}
