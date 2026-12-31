/*
  Emcee poll memory keeps feed cursors and imported shares, including
  movies that were imported and later deleted.
*/

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  EMCEE_POLL_MAX_POSTS,
  hasImportedShare,
  remainingHistoryPosts,
  remainingPollPosts,
  rememberImportedShare,
  updateEmceeCursor,
  upsertPendingShare,
} from "../src/emcee-poll.js";

describe("emcee poll memory", () => {
  it("treats an imported movie name as already imported after the movie is gone", () => {
    const imported = rememberImportedShare([], {
      statusId: "10",
      videoName: "Night Feature",
    });
    assert.equal(hasImportedShare(imported, { videoName: "night feature" }), true);
    assert.equal(hasImportedShare(imported, { statusId: "10" }), true);
    assert.equal(hasImportedShare(imported, { videoName: "Other Feature" }), false);
  });

  it("moves the feed cursor to the newest and oldest scanned posts", () => {
    const cursor = updateEmceeCursor(
      { newestId: "20", oldestId: "15", historyComplete: false },
      [{ id: "30" }, { id: "12" }],
      { historyComplete: true },
    );
    assert.deepEqual(cursor, {
      newestId: "30",
      oldestId: "12",
      historyComplete: true,
      fetchedCount: 0,
    });
  });

  it("stops history after 400 posts for one emcee", () => {
    assert.equal(EMCEE_POLL_MAX_POSTS, 400);
    assert.equal(remainingPollPosts(0), 400);
    assert.equal(remainingPollPosts(400), 0);
    assert.equal(remainingHistoryPosts({ fetchedCount: 360 }), 40);
    assert.equal(remainingHistoryPosts({ fetchedCount: 400 }), 0);
    const cursor = updateEmceeCursor(
      { newestId: "20", oldestId: "15", fetchedCount: 360 },
      [{ id: "12" }],
      { fetchedCount: 400 },
    );
    assert.equal(cursor.fetchedCount, 400);
    assert.equal(cursor.historyComplete, true);
  });

  it("keeps one pending share for a video name", () => {
    const pending = upsertPendingShare(
      [{ statusId: "1", movie: { videoName: "Night Feature" }, sourceLabel: "@host" }],
      { statusId: "2", movie: { videoName: "night feature" }, sourceLabel: "@other" },
    );
    assert.equal(pending.length, 1);
    assert.equal(pending[0].statusId, "2");
  });
});
