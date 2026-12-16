// Server-side reference reducer. Inputs must come from an authenticated, trusted adapter.
// No network, wall clock, payment verification, database or event authorization here.
import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';

function check(condition, message) {
  if (!condition) throw new Error(message);
}
function integer(n, min = 0, max = Number.MAX_SAFE_INTEGER) {
  check(Number.isSafeInteger(n) && n >= min && n <= max, 'invalid integer or out of range');
  return n;
}
function key(value) {
  check(typeof value === 'string' && /^[A-Za-z0-9_:-]{1,128}$/.test(value), 'invalid event or milestone ID');
  return value;
}
function freeze(value) {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
}
export const rules = freeze(JSON.parse(readFileSync(new URL('rules.json', import.meta.url), 'utf8')));
const R = rules;
const seasonDays = integer(R.daysPerWeek, 1) * integer(R.weeksPerSeason, 1);
integer(R.pass.maxLevel, 1, R.weeksPerSeason * integer(R.weeklyGoalSlots, 1));
integer(R.discountPerMilestone, 1);
Object.values(R.gems).forEach(n => integer(n, 1));
Object.values(R.projectPrices).forEach(n => integer(n, 1));
R.pass.premiumGemLevels.forEach(n => integer(n, 1, R.pass.maxLevel));
integer(R.pass.gemsPerAward, 1);
check(new Set(R.weeklyThresholds.map(t => t.goals)).size === R.weeklyThresholds.length, 'duplicate threshold');
for (const t of R.weeklyThresholds) {
  integer(t.goals, 1, R.weeklyGoalSlots);
  for (const v of [t.gems, t.cases, t.milestones]) if (v !== undefined) integer(v, 1);
}

export function initialState() {
  return { version: R.version, revision: 0, lastDay: 0, gems: 0, banked: 0, pinned: null,
    projects: {}, owned: [], retired: [], claims: {}, seasons: {}, receipts: {} };
}
function clock(day) {
  integer(day);
  return { season: 1 + Math.floor(day / seasonDays), week: 1 + Math.floor(day % seasonDays / R.daysPerWeek) };
}
function checkVersion(s) {
  check(s.version === R.version, 'migrate configuration first');
}
function product(itemId) {
  check(typeof itemId === 'string' && Object.hasOwn(R.projectPrices, itemId), 'not a project');
  return R.projectPrices[itemId];
}
export function quote(s, itemId) {
  checkVersion(s);
  const current = product(itemId);
  check(!s.owned.includes(itemId) && !s.retired.includes(itemId), 'owned or retired');
  const project = s.projects[itemId];
  const base = Math.min(current, project?.lockedBase ?? current);
  const remaining = Math.max(0, base - (project?.applied ?? 0) * R.discountPerMilestone);
  return { itemId, expectedRevision: s.revision, version: s.version, base, remaining,
    milestonesLeft: Math.ceil(remaining / R.discountPerMilestone), shortfall: Math.max(0, remaining - s.gems) };
}

// A single trusted source event has one stable ID per player. Persist the returned state
// and its ledger / entitlement writes atomically. Never issue grants on a replay.
export function apply(previous, event) {
  checkVersion(previous);
  const receiptId = 'e:' + key(event.id);
  const { expectedRevision, ...payload } = event;
  const seen = previous.receipts[receiptId];
  if (seen) {
    check(isDeepStrictEqual(payload, seen.payload), 'event ID collision');
    return { state: previous, grants: structuredClone(seen.grants), replayed: true };
  }
  check(expectedRevision === previous.revision, 'stale revision');
  check(event.day >= previous.lastDay, 'backdated event');
  const { season, week } = clock(event.day);
  const s = structuredClone(previous);
  const grants = [];
  const emit = (kind, value) => grants.push({ kind, ...value });
  const seasonState = id => s.seasons[id] ??= { goals: [], level: 0, premium: false };
  function gems(amount, source) {
    s.gems = integer(s.gems + amount);
    emit('gems', { amount, source });
  }
  function once(claim, amount) {
    if (s.claims[claim]) return;
    s.claims[claim] = true;
    gems(amount, claim);
  }
  function passReward(id, track, level) {
    const rewardId = track + ':' + level;
    emit('pass', { season: id, rewardId });
    if (track === 'premium' && R.pass.premiumGemLevels.includes(level)) {
      gems(R.pass.gemsPerAward, 'season:' + id + ':' + rewardId);
    }
  }
  function finish(itemId, source) {
    delete s.projects[itemId];
    if (s.pinned === itemId) s.pinned = null;
    s.owned.push(itemId);
    emit('cosmetic', { itemId, source });
  }
  function applyPoint() {
    const itemId = s.pinned;
    check(itemId && s.banked > 0, 'pin a project and earn a milestone');
    const q = quote(s, itemId);
    check(q.remaining > 0, 'settle completed project first');
    s.banked--;
    s.projects[itemId].applied++;
    emit('discount', { itemId, amount: Math.min(q.remaining, R.discountPerMilestone) });
    if (quote(s, itemId).remaining === 0) finish(itemId, 'project');
  }
  function threshold(t) {
    const source = 'weekly:' + season + ':' + week + ':' + t.goals;
    if (t.gems) gems(t.gems, source);
    if (t.cases) emit('case', { count: t.cases, source });
    for (let i = 0; i < (t.milestones ?? 0); i++) {
      s.banked++;
      emit('milestone', { count: 1, source });
      if (s.pinned) applyPoint();
    }
  }
  const { itemId } = event;
  switch (event.type) {
    case 'tutorial': once('tutorial', R.gems.tutorial); break;
    case 'daily': once('day:' + event.day, R.gems.daily); break;
    case 'crew':
    case 'solo': once('challenge:' + season + ':' + week, R.gems.soloOrCrewWeekly); break;
    case 'career':
    case 'achievement': once(event.type + ':' + key(event.milestoneId), R.gems[event.type]); break;
    case 'goal': {
      check(event.season === season, 'wrong season');
      const targetWeek = integer(event.week, 1, week);
      const slot = integer(event.slot, 1, R.weeklyGoalSlots);
      const t = seasonState(season);
      const goal = targetWeek + ':' + slot;
      if (t.goals.includes(goal)) break;
      t.goals.push(goal);
      if (targetWeek === week) {
        const count = t.goals.filter(g => g.startsWith(week + ':')).length;
        const reached = R.weeklyThresholds.find(r => r.goals === count);
        if (reached) threshold(reached);
      }
      if (t.level < R.pass.maxLevel) {
        passReward(season, 'free', ++t.level);
        if (t.premium) passReward(season, 'premium', t.level);
      }
      break;
    }
    case 'passVerified': {
      // Trusted provider confirmation only. A delayed callback belongs to its original season.
      integer(event.purchaseDay, 0, event.day);
      check(clock(event.purchaseDay).season === event.season, 'invalid purchase season');
      const t = seasonState(event.season);
      if (t.premium) break;
      t.premium = true;
      for (let i = 1; i <= t.level; i++) passReward(event.season, 'premium', i);
      break;
    }
    case 'pin': {
      const q = quote(s, itemId);
      s.projects[itemId] ??= { lockedBase: q.base, applied: 0 };
      s.pinned = itemId;
      break;
    }
    case 'unpin': s.pinned = null; break;
    case 'assign': applyPoint(); break;
    case 'buy': {
      const q = quote(s, itemId);
      check(event.version === q.version && event.remaining === q.remaining, 'refresh quote');
      check(q.shortfall === 0, 'insufficient gems');
      if (q.remaining) gems(-q.remaining, 'project:' + itemId);
      finish(itemId, 'store');
      break;
    }
    case 'retire':
    case 'legacy': {
      product(itemId);
      if (s.owned.includes(itemId)) break;
      const count = s.projects[itemId]?.applied ?? 0;
      if (count) {
        s.banked += count;
        emit('restored', { itemId, count });
      }
      delete s.projects[itemId];
      if (s.pinned === itemId) s.pinned = null;
      if (event.type === 'legacy') finish(itemId, 'legacy');
      else if (!s.retired.includes(itemId)) s.retired.push(itemId);
      break;
    }
    default: throw new Error('unsupported event');
  }
  integer(s.gems);
  integer(s.banked);
  s.revision = integer(s.revision + 1);
  s.lastDay = event.day;
  s.receipts[receiptId] = structuredClone({ payload, grants });
  return { state: s, grants, replayed: false };
}
