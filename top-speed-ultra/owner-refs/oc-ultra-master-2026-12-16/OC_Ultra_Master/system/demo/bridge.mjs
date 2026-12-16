// LOCAL EXAMPLE ONLY. One account per instance. No network, auth, billing or persistence.
// Source events, state, pool and snapshot resolution belong to a trusted server in a game.
import { readFileSync } from 'node:fs';
import { initialState, apply } from '../progression/engine.mjs';
import { freshState, createCases } from '../cases/engine.mjs';
import { STYLE, vesperaGrant } from '../vespera/vespera.mjs';

const pool = JSON.parse(readFileSync(new URL('../../config/after-hours-pool.json', import.meta.url)));
function requireValue(ok, message) {
  if (!ok) throw new Error(message);
}

// Stage the milestone against the new collection before publishing the transaction.
// The optional operation receipt is newly allocated and has not yet been returned.
function withMilestone(staged, source, receipt) {
  const styleId = vesperaGrant(staged.collection.owned, staged.styleOwned);
  if (!styleId) return staged;
  const grant = { id: 'collection:' + styleId, styleId, source };
  if (receipt) receipt.styleGrant = grant;
  return {
    ...staged, styleOwned: [...staged.styleOwned, styleId],
    styleReceipts: new Map(staged.styleReceipts).set(styleId, grant)
  };
}

export function localDemo({ collection = freshState(), styleOwned = [], drawInt, lookupSnapshot } = {}) {
  // drawInt and lookupSnapshot exist only to script local fixtures.
  const current = createCases(pool, { drawInt });
  const lookup = lookupSnapshot ?? (hash => hash === current.snapshot ? current : undefined);
  current.preview(collection); // Reject malformed fixture state.
  requireValue(!collection.owned.includes(STYLE) && Array.isArray(styleOwned) &&
    new Set(styleOwned).size === styleOwned.length &&
    [...styleOwned].every(id => typeof id === 'string' && id.trim() === id && id.length),
    'Invalid style inventory');
  let db = withMilestone({
    styleOwned: [...styleOwned], styleReceipts: new Map(),
    progression: initialState(), collection: structuredClone(collection),
    inventoryRevision: 0, cases: new Map(), passGrants: new Map(), redemptions: new Map()
  }, 'load');

  function resolve(hash) {
    const engine = hash && lookup(hash);
    requireValue(engine && engine.snapshot === hash, 'Missing or mismatched case snapshot');
    return engine;
  }
  function entitlement(id) {
    requireValue(typeof id === 'string' && db.cases.has(id), 'Missing case ID or entitlement');
    return db.cases.get(id);
  }

  function verifiedGoal(event) {
    requireValue(event?.type === 'goal', 'Only verified weekly goals in this demo');
    const result = apply(db.progression, event);
    if (result.replayed) return { replayed: true, issued: [] }; // Never repost prior grants.
    const cases = new Map(db.cases);
    const passGrants = new Map(db.passGrants);
    const issued = [];
    for (const grant of result.grants) {
      if (grant.kind === 'case') {
        const snapshot = resolve(current.snapshot).snapshot;
        for (let i = 1; i <= grant.count; i++) {
          const id = 'case:' + grant.source + ':' + i;
          requireValue(!cases.has(id), 'Duplicate case grant');
          cases.set(id, { id, snapshot, receipt: null });
          issued.push(id);
        }
      } else if (grant.kind === 'pass') {
        // Preserve the pending entitlement. A live adapter resolves this ID against the pass manifest.
        const key = grant.season + ':' + grant.rewardId;
        requireValue(!passGrants.has(key), 'Duplicate pass grant');
        passGrants.set(key, structuredClone(grant));
      }
      // Gem and milestone grants are already reflected in result.state.
    }
    // Publish the new state once, after validation. Production requires a durable transaction.
    db = { ...db, progression: result.state, cases, passGrants };
    return { replayed: false, issued };
  }

  function preview(id) {
    const entry = entitlement(id);
    requireValue(!entry.receipt, 'Case already opened');
    const odds = resolve(entry.snapshot).preview(db.collection);
    return { caseId: id, inventoryRevision: db.inventoryRevision, ...odds };
  }

  function open(id, confirmed) {
    const entry = entitlement(id);
    // A retry returns the stored reveal even if its pool later became unavailable.
    if (entry.receipt) return { replayed: true, receipt: structuredClone(entry.receipt) };
    const engine = resolve(entry.snapshot);
    requireValue(confirmed?.caseId === id && confirmed.snapshot === entry.snapshot &&
      confirmed.inventoryRevision === db.inventoryRevision && typeof confirmed.revision === 'string',
      'Stale or missing case preview');
    const { next, ...outcome } = engine.open(db.collection, confirmed.revision);
    const receipt = { caseId: id, ...outcome };
    const cases = new Map(db.cases);
    cases.set(id, { ...entry, receipt }); // A receipt marks this case consumed.
    db = withMilestone({ ...db, collection: next, cases,
      inventoryRevision: db.inventoryRevision + 1 }, 'case', receipt);
    // Only after commitment may a caller start revealing the saved result.
    return { replayed: false, receipt: structuredClone(receipt) };
  }

  function redeem(requestId, itemId) {
    requireValue(typeof requestId === 'string' && requestId.trim(), 'Missing redemption ID');
    const prior = db.redemptions.get(requestId);
    if (prior) {
      requireValue(prior.itemId === itemId, 'Redemption ID collision');
      return { replayed: true, receipt: structuredClone(prior) };
    }
    const { next, ...outcome } = current.redeem(db.collection, itemId);
    const receipt = { requestId, ...outcome };
    const redemptions = new Map(db.redemptions).set(requestId, receipt);
    db = withMilestone({ ...db, collection: next, redemptions,
      inventoryRevision: db.inventoryRevision + 1 }, 'redemption', receipt);
    return { replayed: false, receipt: structuredClone(receipt) };
  }

  return { verifiedGoal, preview, open, redeem, inspect: () => structuredClone(db) };
}
