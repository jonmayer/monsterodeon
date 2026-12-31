/*
  Remember where each emcee feed was scanned, and which movie shares
  were already imported. A deleted movie stays imported, so a later poll
  does not offer that configuration again.
*/

export const EMCEE_POLL_PAGE_SIZE = 40;
export const EMCEE_POLL_MAX_POSTS = 400;

/** Posts still allowed in this poll for one emcee. */
export function remainingPollPosts(fetchedThisPoll) {
  const fetched = Math.max(0, Number(fetchedThisPoll) || 0);
  return Math.max(0, EMCEE_POLL_MAX_POSTS - fetched);
}

/** Older posts still allowed for one emcee before the 400-post history cap. */
export function remainingHistoryPosts(cursor) {
  if (cursor?.historyComplete) return 0;
  const fetched = Math.max(0, Number(cursor?.fetchedCount) || 0);
  return Math.max(0, EMCEE_POLL_MAX_POSTS - fetched);
}

export function emptyEmceePoll() {
  return {
    cursors: {},
    importedShares: [],
    pendingShares: [],
  };
}

/** Mastodon acct key, without a leading @. */
export function normalizeEmceeKey(acct) {
  return String(acct || "").trim().replace(/^@/, "").toLowerCase();
}

export function importedShareName(name) {
  return String(name || "").trim().toLowerCase();
}

export function hasImportedShare(importedShares, { statusId, videoName } = {}) {
  const name = importedShareName(videoName);
  const id = String(statusId || "");
  return (importedShares || []).some((item) =>
    (id && item.statusId === id) || (name && item.videoName === name),
  );
}

export function rememberImportedShare(importedShares, { statusId, videoName } = {}) {
  const next = [...(importedShares || [])];
  if (hasImportedShare(next, { statusId, videoName })) return next;
  next.push({
    statusId: String(statusId || ""),
    videoName: importedShareName(videoName),
  });
  return next;
}

export function compareStatusIds(left, right) {
  const a = BigInt(left);
  const b = BigInt(right);
  if (a === b) return 0;
  return a > b ? 1 : -1;
}

function newerStatusId(left, right) {
  if (!left) return right || "";
  if (!right) return left;
  return compareStatusIds(left, right) >= 0 ? left : right;
}

function olderStatusId(left, right) {
  if (!left) return right || "";
  if (!right) return left;
  return compareStatusIds(left, right) <= 0 ? left : right;
}

/** Move an emcee cursor to cover every status scanned in this poll. */
export function updateEmceeCursor(cursor, statuses, { historyComplete, fetchedCount } = {}) {
  let newestId = cursor?.newestId || "";
  let oldestId = cursor?.oldestId || "";
  for (const status of statuses || []) {
    const id = String(status?.id || "");
    if (!id) continue;
    newestId = newerStatusId(newestId, id);
    oldestId = olderStatusId(oldestId, id);
  }
  const previousFetched = Math.max(0, Number(cursor?.fetchedCount) || 0);
  const nextFetched = fetchedCount == null
    ? previousFetched
    : Math.max(previousFetched, Math.max(0, Number(fetchedCount) || 0));
  return {
    newestId,
    oldestId,
    historyComplete: Boolean(cursor?.historyComplete || historyComplete || nextFetched >= EMCEE_POLL_MAX_POSTS),
    fetchedCount: nextFetched,
  };
}

export function normalizeEmceePoll(saved) {
  const source = saved && typeof saved === "object" ? saved : {};
  const cursors = {};
  for (const [key, cursor] of Object.entries(source.cursors || {})) {
    const emcee = normalizeEmceeKey(key);
    if (!emcee || !cursor || typeof cursor !== "object") continue;
    const fetchedCount = Math.max(0, Number(cursor.fetchedCount) || 0);
    cursors[emcee] = {
      newestId: String(cursor.newestId || ""),
      oldestId: String(cursor.oldestId || ""),
      historyComplete: Boolean(cursor.historyComplete) || fetchedCount >= EMCEE_POLL_MAX_POSTS,
      fetchedCount,
    };
  }
  const importedShares = Array.isArray(source.importedShares)
    ? source.importedShares
      .map((item) => ({
        statusId: String(item?.statusId || ""),
        videoName: importedShareName(item?.videoName),
      }))
      .filter((item) => item.statusId || item.videoName)
    : [];
  const pendingShares = Array.isArray(source.pendingShares)
    ? source.pendingShares.filter((item) => item?.movie?.videoName)
    : [];
  return { cursors, importedShares, pendingShares };
}

/**
 * Keep a found share until it is imported. A later poll can show it again
 * even after the feed cursor has moved past that post.
 */
export function upsertPendingShare(pendingShares, candidate) {
  const statusId = String(candidate?.statusId || "");
  const name = importedShareName(candidate?.movie?.videoName);
  const next = (pendingShares || []).filter((item) =>
    String(item.statusId || "") !== statusId && importedShareName(item.movie?.videoName) !== name,
  );
  next.push(candidate);
  return next;
}

export function removePendingShare(pendingShares, { statusId, videoName } = {}) {
  const id = String(statusId || "");
  const name = importedShareName(videoName);
  return (pendingShares || []).filter((item) =>
    String(item.statusId || "") !== id && importedShareName(item.movie?.videoName) !== name,
  );
}
