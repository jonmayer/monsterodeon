/*
  Tag names may contain only letters, numbers, and underscores.
  These tests cover the sanitizer used when a tags box is finished.
*/

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  normalizeHashtag,
  parseHashtagList,
  sanitizeFollowedHashtag,
  sanitizePostHashtags,
} from "../src/config.js";

describe("sanitizePostHashtags", () => {
  it("removes illegal characters from each tag", () => {
    assert.equal(
      sanitizePostHashtags("#monster-don, live! #ok_1"),
      "#monsterdon live #ok_1",
    );
  });

  it("keeps legal tags and a leading hash", () => {
    assert.equal(sanitizePostHashtags("#monsterdon other_2"), "#monsterdon other_2");
  });

  it("drops a tag that has no legal characters left", () => {
    assert.equal(sanitizePostHashtags("#ok #---"), "#ok");
  });
});

describe("sanitizeFollowedHashtag", () => {
  it("removes illegal characters from the followed tag", () => {
    assert.equal(sanitizeFollowedHashtag("#Monster-Don!"), "#MonsterDon");
  });

  it("treats spaces as illegal in the single followed tag", () => {
    assert.equal(sanitizeFollowedHashtag("monster don"), "monsterdon");
  });
});

describe("normalizeHashtag", () => {
  it("returns a lowercase legal name for API calls", () => {
    assert.equal(normalizeHashtag("#Monster-Don"), "monsterdon");
  });
});

describe("parseHashtagList", () => {
  it("adds a hash and drops illegal characters", () => {
    assert.deepEqual(parseHashtagList("monster-don, #ok_1"), ["#monsterdon", "#ok_1"]);
  });
});
