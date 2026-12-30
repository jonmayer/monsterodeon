/*
  Emcee polling imports a parsed share only when that video name is new.
  An existing movie configuration is left unchanged.
*/

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { shouldImportSharedMovie } from "../src/config.js";

const saved = [
  { id: "movie-1", videoName: "Flower" },
  { id: "movie-2", videoName: "Second Feature" },
];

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
