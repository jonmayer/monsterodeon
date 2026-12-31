import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  inferSoftwareFromInstance,
  normalizeInstanceUrl,
  softwareDisplayName,
  softwareFamily,
  tokenGuide,
} from "../src/instance.js";

describe("normalizeInstanceUrl", () => {
  it("adds https and keeps the origin", () => {
    assert.equal(normalizeInstanceUrl("mastodon.social"), "https://mastodon.social");
    assert.equal(normalizeInstanceUrl(" https://mstdn.social/@user "), "https://mstdn.social");
  });

  it("rejects blank, credentialed, and non-https remote URLs", () => {
    assert.throws(() => normalizeInstanceUrl(""), /Enter a Mastodon instance/);
    assert.throws(() => normalizeInstanceUrl("https://user:pass@mastodon.social"), /username or password/);
    assert.throws(() => normalizeInstanceUrl("http://mastodon.social"), /https/);
  });
});

describe("software identity", () => {
  it("maps forks onto the matching token instructions", () => {
    assert.equal(softwareFamily("hometown"), "mastodon");
    assert.equal(softwareFamily("GoToSocial"), "gotosocial");
    assert.equal(softwareFamily("akkoma"), "pleroma");
    assert.equal(softwareFamily("sharkey"), "misskey");
    assert.equal(softwareDisplayName("gotosocial"), "GoToSocial");
  });

  it("infers software from a Mastodon instance record", () => {
    assert.equal(inferSoftwareFromInstance({ version: "5.0.4+glitch" }), "mastodon");
    assert.equal(
      inferSoftwareFromInstance({ version: "2.7.2 (compatible; Akkoma 3.20.3)" }),
      "akkoma",
    );
    assert.equal(
      inferSoftwareFromInstance({ version: "3.5.3 (compatible; Pixelfed 0.16.0)" }),
      "pixelfed",
    );
    assert.equal(
      inferSoftwareFromInstance({ source_url: "https://codeberg.org/superseriousbusiness/gotosocial" }),
      "gotosocial",
    );
  });
});

describe("tokenGuide", () => {
  it("links to the closest token page for each software family", () => {
    assert.equal(
      tokenGuide("mastodon", "https://mastodon.social").href,
      "https://mastodon.social/settings/applications/new",
    );
    assert.equal(
      tokenGuide("gotosocial", "https://gts.example").href,
      "https://gts.example/settings/user/applications/new",
    );
    assert.equal(
      tokenGuide("pixelfed", "https://pixelfed.social").href,
      "https://pixelfed.social/settings/applications",
    );
    assert.equal(
      tokenGuide("sharkey", "https://sharkey.world").href,
      "https://sharkey.world/settings/api",
    );
  });
});
