/*
  Emcee polling imports a parsed share only when that video name is new.
  An existing movie configuration is left unchanged.
*/

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { addImportedMovie, movieHasNameAndUrl, shouldImportSharedMovie } from "../src/config.js";

const saved = [
  { id: "movie-1", videoName: "Flower" },
  { id: "movie-2", videoName: "Second Feature" },
];

describe("movieHasNameAndUrl", () => {
  it("requires both a video name and a video URL", () => {
    assert.equal(movieHasNameAndUrl({ videoName: "Flower", videoUrl: "https://example.test/a.mp4" }), true);
    assert.equal(movieHasNameAndUrl({ videoName: "Flower", videoUrl: "" }), false);
    assert.equal(movieHasNameAndUrl({ videoName: "  ", videoUrl: "https://example.test/a.mp4" }), false);
    assert.equal(movieHasNameAndUrl({ videoName: "Flower" }), false);
  });
});

describe("shouldImportSharedMovie", () => {
  it("imports a share whose video name is not already saved", () => {
    assert.equal(shouldImportSharedMovie(saved, { videoName: "Night Feature" }), true);
  });

  it("does not import a share whose video name is already saved", () => {
    assert.equal(shouldImportSharedMovie(saved, { videoName: "Flower" }), false);
  });

  it("treats video names as the same when only case or spaces differ", () => {
    assert.equal(shouldImportSharedMovie(saved, { videoName: "  flower  " }), false);
    assert.equal(shouldImportSharedMovie(saved, { videoName: "SECOND FEATURE" }), false);
  });

  it("does not import a share with no video name", () => {
    assert.equal(shouldImportSharedMovie(saved, { videoName: "   " }), false);
    assert.equal(shouldImportSharedMovie(saved, {}), false);
  });

  it("imports into an empty movie list", () => {
    assert.equal(shouldImportSharedMovie([], { videoName: "Flower" }), true);
  });
});

describe("addImportedMovie", () => {
  it("adds a movie whose name is new", () => {
    const result = addImportedMovie(saved, {
      videoName: "Night Feature",
      videoUrl: "https://example.test/night.mp4",
    }, "movie-3");
    assert.equal(result.saved.id, "movie-3");
    assert.deepEqual(result.movies.map((movie) => movie.videoName), [
      "Flower",
      "Second Feature",
      "Night Feature",
    ]);
  });

  it("leaves an existing movie unchanged when the imported name matches", () => {
    const existing = [
      { id: "movie-1", videoName: "Flower", videoUrl: "https://example.test/flower.mp4" },
    ];
    const result = addImportedMovie(existing, {
      id: "movie-1",
      videoName: "flower",
      videoUrl: "https://example.test/other.mp4",
    }, "movie-9");
    assert.equal(result.saved, null);
    assert.equal(result.movies, existing);
    assert.equal(result.movies[0].videoUrl, "https://example.test/flower.mp4");
    assert.equal(result.movies[0].id, "movie-1");
  });
});
