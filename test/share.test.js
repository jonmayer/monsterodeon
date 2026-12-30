/*
  Share posts are how one Monsterodeon user hands a movie configuration
  to another. These tests cover formatting, parsing, and rejection of
  posts that are not a version 1 movie share.
*/

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  formatMovieShare,
  htmlToPlainText,
  parseMovieShare,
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
  it("writes a version 1 #monsterodeon post a person can read", () => {
    const text = formatMovieShare(movie);

    assert.match(text, /^#monsterodeon\n/);
    assert.match(text, /^version: 1$/m);
    assert.match(text, /^videoName: Flower$/m);
    assert.match(text, /^videoUrl: https:\/\/interactive-examples\.mdn\.mozilla\.net\/media\/cc0-videos\/flower\.mp4$/m);
    assert.match(text, /^postHashtags: #monsterdon$/m);
    assert.match(text, /^followedHashtag: monsterdon$/m);
    assert.match(text, /^visibility: unlisted$/m);
    assert.match(text, /^sensitive: true$/m);
    assert.match(text, /^contentWarning: bright colors$/m);
  });

  it("strips a leading # from the followed hashtag", () => {
    const text = formatMovieShare({ ...movie, followedHashtag: "#Monsterdon" });
    assert.match(text, /^followedHashtag: Monsterdon$/m);
  });
});

describe("parseMovieShare", () => {
  it("round-trips a formatted share back into the same movie fields", () => {
    assert.deepEqual(parseMovieShare(formatMovieShare(movie)), {
      videoName: "Flower",
      videoUrl: movie.videoUrl,
      postHashtags: "#monsterdon",
      followedHashtag: "monsterdon",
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

    assert.match(text, /^startTime: 2026-12-30 20:00:00$/m);
    assert.match(text, /^timeZone: America\/New_York$/m);
    assert.match(text, /^startAt: 2026-12-31T01:00:00.000Z$/m);
    assert.equal(parseMovieShare(text).startAt, shared.startAt);
    assert.equal(parseMovieShare(text).timeZone, shared.timeZone);
  });

  it("parses a Mastodon HTML post that uses line breaks", () => {
    const html = formatMovieShare(movie).replaceAll("\n", "<br />");
    const parsed = parseMovieShare(htmlToPlainText(`<p>${html}</p>`));

    assert.equal(parsed.videoName, "Flower");
    assert.equal(parsed.visibility, "unlisted");
    assert.equal(parsed.sensitive, true);
    assert.equal(parsed.contentWarning, "bright colors");
  });

  it("accepts keys in any letter case and sensitive values such as yes", () => {
    const parsed = parseMovieShare(`
#Monsterodeon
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
    const parsed = parseMovieShare("#monsterodeon\nversion: 1\nvideoName: Flower\nvisibility: friends\n");
    assert.equal(parsed.visibility, "public");
  });

  it("rejects a post without the #monsterodeon hashtag", () => {
    assert.equal(parseMovieShare("version: 1\nvideoName: Flower\n"), null);
  });

  it("rejects a share whose version is not 1", () => {
    assert.equal(parseMovieShare("#monsterodeon\nversion: 2\nvideoName: Flower\n"), null);
  });

  it("rejects a share with no video name", () => {
    assert.equal(parseMovieShare("#monsterodeon\nversion: 1\nvideoName:\n"), null);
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
