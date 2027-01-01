import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { excessFeedIds, FEED_MAX_POSTS } from "../src/feed.js";

describe("live feed cap", () => {
  it("keeps the newest 150 posts", () => {
    assert.equal(FEED_MAX_POSTS, 150);
    const ids = Array.from({ length: 153 }, (_, index) => String(153 - index));
    assert.deepEqual(excessFeedIds(ids), ["3", "2", "1"]);
  });

  it("drops nothing while the pane is within the cap", () => {
    assert.deepEqual(excessFeedIds(["3", "2", "1"]), []);
  });
});
