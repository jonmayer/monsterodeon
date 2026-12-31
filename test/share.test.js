/*
  Share posts are how one Monsterodeon user hands a movie configuration
  to another. These tests cover formatting, parsing, and rejection of
  posts that are not a version 1 movie share.
*/

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  formatImportDetails,
  formatMovieShare,
  formatMovieShareWarning,
  formatShareSourceLabel,
  htmlToPlainText,
  importedHostname,
  importedMovieHostIsPublic,
  isPrivateAddress,
  parseImportedShareText,
  parseMovieShare,
  sanitizeImportedVideoUrl,
  SHARE_POST_MAX_LENGTH,
  truncateSharePost,
} from "../src/share.js";

const movie = {
  videoName: "Flower",
  videoUrl: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
  postHashtags: "#monsterdon",
  followedHashtag: "monsterdon",
  visibility: "unlisted",
  sensitive: true,
  contentWarning: "bright colors",
};

describe("formatMovieShare", () => {
  it("writes a content warning title and a version 1 body", () => {
    const text = formatMovieShare(movie);

    assert.equal(formatMovieShareWarning(movie), "#monsterodeon configuration for \"Flower\"");
    assert.match(text, /^#monsterodeon$/m);
    assert.match(text, /^version: 1$/m);
    assert.match(text, /^videoName: Flower$/m);
    assert.match(text, /^videoUrl: https:\/\/interactive-examples\.mdn\.mozilla\.net\/media\/cc0-videos\/flower\.mp4$/m);
    assert.match(text, /^postHashtags: monsterdon$/m);
    assert.match(text, /^followedHashtag: monsterdon$/m);
    assert.match(text, /^visibility: unlisted$/m);
    assert.match(text, /^sensitive: true$/m);
    assert.match(text, /^contentWarning: bright colors$/m);
  });

  it("leaves the video URL blank when the movie has no URL", () => {
    const text = formatMovieShare({ ...movie, videoUrl: "" });
    assert.match(text, /^videoUrl:\s*$/m);
  });

  it("strips a leading # from the followed hashtag", () => {
    const text = formatMovieShare({ ...movie, followedHashtag: "#Monsterdon" });
    assert.match(text, /^followedHashtag: Monsterdon$/m);
  });

  it("puts #monsterodeon in the body and strips # from every field value", () => {
    const text = formatMovieShare({
      ...movie,
      videoName: "Flower #Night",
      postHashtags: "#monsterdon, #Other",
      followedHashtag: "#Monsterdon",
      contentWarning: "#spoilers ahead",
    });
    assert.match(text, /^#monsterodeon$/m);
    assert.match(text, /^videoName: Flower Night$/m);
    assert.match(text, /^postHashtags: monsterdon, Other$/m);
    assert.match(text, /^followedHashtag: Monsterdon$/m);
    assert.match(text, /^contentWarning: spoilers ahead$/m);
    assert.equal(text.split("#").length - 1, 1);
  });
});

describe("parseMovieShare", () => {
  it("round-trips a formatted share back into the same movie fields", () => {
    assert.deepEqual(parseMovieShare(formatMovieShare(movie)), {
      videoName: "Flower",
      videoUrl: movie.videoUrl,
      postHashtags: "#monsterdon",
      followedHashtag: "#monsterdon",
      visibility: "unlisted",
      sensitive: true,
      contentWarning: "bright colors",
      startAt: "",
      timeZone: "",
    });
  });

  it("round-trips a zoned start time", () => {
    const shared = {
      ...movie,
      startAt: "2026-12-31T01:00:00.000Z",
      timeZone: "America/New_York",
    };
    const text = formatMovieShare(shared);

    assert.match(text, /^startTime: 2026-12-30 20:00$/m);
    assert.match(text, /^timeZone: America\/New_York$/m);
    assert.match(text, /^startAt: 2026-12-31T01:00:00.000Z$/m);
    assert.equal(parseMovieShare(text).startAt, shared.startAt);
    assert.equal(parseMovieShare(text).timeZone, shared.timeZone);
  });

  it("parses pasted HTML the same way as a polled Mastodon post", () => {
    const html = `<p>${formatMovieShare(movie).replaceAll("\n", "<br />")}</p>`;
    const parsed = parseImportedShareText(html);
    assert.equal(parsed.videoName, "Flower");
    assert.equal(parsed.videoUrl, movie.videoUrl);
  });

  it("parses a Mastodon HTML post that uses line breaks", () => {
    const html = formatMovieShare(movie).replaceAll("\n", "<br />");
    const parsed = parseMovieShare(htmlToPlainText(`<p>${html}</p>`));

    assert.equal(parsed.videoName, "Flower");
    assert.equal(parsed.visibility, "unlisted");
    assert.equal(parsed.sensitive, true);
    assert.equal(parsed.contentWarning, "bright colors");
  });

  it("ignores any text before the version line", () => {
    const parsed = parseMovieShare(`
#monsterodeon configuration for Night Feature
A note the emcee added.
VERSION: 1
VideoName: Night Feature
VideoUrl: https://example.test/night.mp4
Visibility: private
Sensitive: yes
`);

    assert.equal(parsed.videoName, "Night Feature");
    assert.equal(parsed.videoUrl, "https://example.test/night.mp4");
    assert.equal(parsed.visibility, "private");
    assert.equal(parsed.sensitive, true);
  });

  it("falls back to public when visibility is missing or unknown", () => {
    const parsed = parseMovieShare("version: 1\nvideoName: Flower\nvisibility: friends\n");
    assert.equal(parsed.visibility, "public");
  });

  it("parses a body that starts at the version line", () => {
    const parsed = parseMovieShare("version: 1\nvideoName: Flower\n");
    assert.equal(parsed.videoName, "Flower");
  });

  it("parses a share whose body starts with #monsterodeon", () => {
    const parsed = parseMovieShare(formatMovieShare(movie));
    assert.equal(parsed.videoName, "Flower");
    assert.equal(parsed.videoUrl, movie.videoUrl);
  });

  it("parses copied title and body text", () => {
    const copied = `${formatMovieShareWarning(movie)}\n\n${formatMovieShare(movie)}`;
    const parsed = parseMovieShare(copied);
    assert.equal(parsed.videoName, "Flower");
    assert.equal(parsed.videoUrl, movie.videoUrl);
  });

  it("parses Mastodon HTML that turns #monsterodeon into a hashtag link", () => {
    const html = [
      "<p>",
      '<a href="https://mstdn.social/tags/monsterodeon" class="mention hashtag" rel="tag">#<span>monsterodeon</span></a><br />',
      "version: 1<br />",
      "videoName: Flower<br />",
      `videoUrl: ${movie.videoUrl}`,
      "</p>",
    ].join("");
    const parsed = parseImportedShareText(html);
    assert.equal(parsed.videoName, "Flower");
    assert.equal(parsed.videoUrl, movie.videoUrl);
  });

  it("puts # back on hashtag fields when a share is parsed", () => {
    const parsed = parseMovieShare([
      "version: 1",
      "videoName: Flower",
      "postHashtags: monsterdon, Other",
      "followedHashtag: Monsterdon",
      "contentWarning: spoilers ahead",
    ].join("\n"));
    assert.equal(parsed.postHashtags, "#monsterdon #Other");
    assert.equal(parsed.followedHashtag, "#Monsterdon");
    assert.equal(parsed.contentWarning, "spoilers ahead");
  });

  it("rejects a share whose version is not 1", () => {
    assert.equal(parseMovieShare("version: 2\nvideoName: Flower\n"), null);
  });

  it("rejects a share with no video name", () => {
    assert.equal(parseMovieShare("version: 1\nvideoName:\n"), null);
  });

  it("rejects a post with no version line", () => {
    assert.equal(parseMovieShare("#monsterodeon\nvideoName: Flower\n"), null);
  });

  it("keeps the first value when a key is repeated", () => {
    const parsed = parseMovieShare([
      "version: 1",
      "videoName: Flower",
      "videoUrl: https://example.test/first.mp4",
      "videoUrl: https://example.test/second.mp4",
      "VideoUrl: https://example.test/third.mp4",
    ].join("\n"));
    assert.equal(parsed.videoUrl, "https://example.test/first.mp4");
  });

  it("rejects a video URL that is not public https", () => {
    assert.equal(parseMovieShare("version: 1\nvideoName: Flower\nvideoUrl: http://example.test/a.mp4\n"), null);
    assert.equal(parseMovieShare("version: 1\nvideoName: Flower\nvideoUrl: https://user:pass@example.test/a.mp4\n"), null);
    assert.equal(parseMovieShare("version: 1\nvideoName: Flower\nvideoUrl: https://127.0.0.1/a.mp4\n"), null);
    assert.equal(parseMovieShare("version: 1\nvideoName: Flower\nvideoUrl: https://192.168.1.2/a.mp4\n"), null);
    assert.equal(parseMovieShare("version: 1\nvideoName: Flower\nvideoUrl: https://localhost./a.mp4\n"), null);
    assert.equal(parseMovieShare("version: 1\nvideoName: Flower\nvideoUrl: https://[::ffff:127.0.0.1]/a.mp4\n"), null);
  });

  it("strips control and bidi characters from the imported name and warning", () => {
    const parsed = parseMovieShare("version: 1\nvideoName: Flow\u202Eer\ncontentWarning: spoil\u0007ers\n");
    assert.equal(parsed.videoName, "Flower");
    assert.equal(parsed.contentWarning, "spoilers");
  });

  it("drops a loose startAt instead of parsing it as a date", () => {
    const parsed = parseMovieShare("version: 1\nvideoName: Flower\nstartAt: December 31, 2026\n");
    assert.equal(parsed.startAt, "");
  });

  it("ignores fields that appear only after the post length cap", () => {
    const prefix = "version: 1\nvideoName: Flower\nvideoUrl: https://example.test/first.mp4\n";
    const parsed = parseMovieShare(`${prefix}${"x".repeat(SHARE_POST_MAX_LENGTH)}\ncontentWarning: hidden`);
    assert.equal(parsed.videoUrl, "https://example.test/first.mp4");
    assert.equal(parsed.contentWarning, "");
  });
});

describe("truncateSharePost", () => {
  it("leaves a short post unchanged", () => {
    assert.equal(truncateSharePost("version: 1\nvideoName: Flower"), "version: 1\nvideoName: Flower");
  });

  it("drops a partial line past the length cap", () => {
    const text = `version: 1\nvideoName: Flower\n${"a".repeat(SHARE_POST_MAX_LENGTH)}`;
    assert.equal(truncateSharePost(text), "version: 1\nvideoName: Flower");
  });
});

describe("sanitizeImportedVideoUrl", () => {
  it("keeps a public https URL", () => {
    assert.equal(
      sanitizeImportedVideoUrl("https://example.test/night.mp4"),
      "https://example.test/night.mp4",
    );
  });

  it("rejects localhost and private IPv6", () => {
    assert.equal(sanitizeImportedVideoUrl("https://localhost/a.mp4"), "");
    assert.equal(sanitizeImportedVideoUrl("https://localhost./a.mp4"), "");
    assert.equal(sanitizeImportedVideoUrl("https://[::1]/a.mp4"), "");
    assert.equal(sanitizeImportedVideoUrl("https://[fc00::1]/a.mp4"), "");
    assert.equal(sanitizeImportedVideoUrl("https://[::ffff:127.0.0.1]/a.mp4"), "");
  });
});

describe("importedHostname", () => {
  it("parses the hostname and drops a trailing dot", () => {
    assert.equal(importedHostname("https://cdn.example.test./night.mp4"), "cdn.example.test");
    assert.equal(importedHostname("https://[::ffff:7f00:1]/a.mp4"), "::ffff:7f00:1");
  });
});

describe("importedMovieHostIsPublic", () => {
  it("treats loopback and RFC 1918 addresses as private", () => {
    assert.equal(isPrivateAddress("127.0.0.1"), true);
    assert.equal(isPrivateAddress("10.1.2.3"), true);
    assert.equal(isPrivateAddress("192.168.0.9"), true);
    assert.equal(isPrivateAddress("::1"), true);
    assert.equal(isPrivateAddress("::ffff:127.0.0.1"), true);
    assert.equal(isPrivateAddress("8.8.8.8"), false);
  });

  it("rejects a hostname that resolves to a private address", async () => {
    const allowed = await importedMovieHostIsPublic(
      { videoUrl: "https://cdn.example.test/night.mp4" },
      async () => ["10.0.0.8"],
    );
    assert.equal(allowed, false);
  });

  it("rejects a hostname when any resolved address is private", async () => {
    const allowed = await importedMovieHostIsPublic(
      { videoUrl: "https://cdn.example.test/night.mp4" },
      async () => ["8.8.8.8", "127.0.0.1"],
    );
    assert.equal(allowed, false);
  });

  it("accepts a hostname that resolves only to public addresses", async () => {
    const allowed = await importedMovieHostIsPublic(
      { videoUrl: "https://cdn.example.test/night.mp4" },
      async () => ["8.8.8.8", "2001:4860:4860::8888"],
    );
    assert.equal(allowed, true);
  });

  it("rejects a hostname that does not resolve", async () => {
    const allowed = await importedMovieHostIsPublic(
      { videoUrl: "https://cdn.example.test/night.mp4" },
      async () => [],
    );
    assert.equal(allowed, false);
  });
});

describe("formatImportDetails", () => {
  it("lists the tainted fields the import dialog shows", () => {
    assert.deepEqual(formatImportDetails({
      videoUrl: "https://example.test/night.mp4",
      startAt: "2026-12-31T01:00:00.000Z",
      timeZone: "UTC",
      followedHashtag: "#monsterdon",
      postHashtags: "#monsterdon",
      visibility: "public",
      sensitive: false,
      contentWarning: "",
    }), [
      "URL: https://example.test/night.mp4",
      "Start: 2026-12-31T01:00:00.000Z UTC",
      "Followed: #monsterdon",
      "Posting: #monsterdon",
      "Visibility: public",
      "Sensitive: no",
      "Warning: none",
    ]);
  });
});

describe("formatShareSourceLabel", () => {
  it("shows the author of a direct post", () => {
    assert.equal(formatShareSourceLabel({ acct: "host" }), "@host");
  });

  it("shows the original author when an emcee boosted the share", () => {
    assert.equal(
      formatShareSourceLabel({ acct: "writer@example.social" }, { acct: "host" }),
      "@writer@example.social, boosted by @host",
    );
  });
});

describe("htmlToPlainText", () => {
  it("keeps line breaks and decodes the entities Mastodon uses", () => {
    assert.equal(
      htmlToPlainText("<p>version: 1<br>videoName: A &amp; B &lt;cut&gt;</p>"),
      "version: 1\nvideoName: A & B <cut>",
    );
  });
});
