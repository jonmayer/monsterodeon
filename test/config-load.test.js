/*
  First visit seeds Big Buck Bunny and leaves New movie selected.
  Later visits keep the saved movie list as the user left it.
*/

import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import {
  EXAMPLE_MOVIE_HASHTAG,
  EXAMPLE_MOVIE_ID,
  EXAMPLE_MOVIE_NAME,
  EXAMPLE_MOVIE_URL,
  clearAppState,
  loadAppState,
  saveAppState,
  STORAGE_KEY,
} from "../src/config.js";

function memoryStorage() {
  const data = new Map();
  return {
    getItem(key) {
      return data.has(key) ? data.get(key) : null;
    },
    setItem(key, value) {
      data.set(key, String(value));
    },
    removeItem(key) {
      data.delete(key);
    },
    clear() {
      data.clear();
    },
  };
}

describe("loadAppState", () => {
  beforeEach(() => {
    globalThis.localStorage = memoryStorage();
  });

  afterEach(() => {
    delete globalThis.localStorage;
  });

  it("adds Big Buck Bunny on the first visit and leaves New movie selected", () => {
    const loaded = loadAppState();
    assert.equal(loaded.seededExample, true);
    assert.equal(loaded.activeMovieId, null);
    assert.equal(loaded.movies.length, 1);
    assert.equal(loaded.movies[0].id, EXAMPLE_MOVIE_ID);
    assert.equal(loaded.movies[0].videoName, EXAMPLE_MOVIE_NAME);
    assert.equal(loaded.movies[0].videoUrl, EXAMPLE_MOVIE_URL);
    assert.equal(loaded.movies[0].postHashtags, EXAMPLE_MOVIE_HASHTAG);
    assert.equal(loaded.movies[0].followedHashtag, EXAMPLE_MOVIE_HASHTAG);
    assert.equal(loaded.config.videoName, "");
    assert.equal(loaded.config.videoUrl, "");
    assert.equal(loaded.setupComplete, false);
  });

  it("keeps New movie selected after the first visit is saved", () => {
    const first = loadAppState();
    saveAppState(first);
    const loaded = loadAppState();
    assert.equal(loaded.seededExample, false);
    assert.equal(loaded.activeMovieId, null);
    assert.equal(loaded.movies[0].videoName, EXAMPLE_MOVIE_NAME);
    assert.equal(JSON.parse(localStorage.getItem(STORAGE_KEY)).activeMovieId, null);
    assert.equal(loaded.setupComplete, false);
  });

  it("does not add Big Buck Bunny to an existing saved movie list", () => {
    saveAppState({
      config: { videoName: "Night Feature", videoUrl: "https://example.test/night.mp4" },
      movies: [{
        id: "night",
        videoName: "Night Feature",
        videoUrl: "https://example.test/night.mp4",
        postHashtags: "#monsterdon",
        followedHashtag: "monsterdon",
      }],
      activeMovieId: "night",
    });
    const loaded = loadAppState();
    assert.equal(loaded.movies.length, 1);
    assert.equal(loaded.movies[0].videoName, "Night Feature");
    assert.equal(loaded.activeMovieId, "night");
    assert.equal(loaded.setupComplete, true);
  });

  it("restores armed movie ids that still exist", () => {
    saveAppState({
      config: { videoName: "Night Feature", videoUrl: "https://example.test/night.mp4" },
      movies: [{
        id: "night",
        videoName: "Night Feature",
        videoUrl: "https://example.test/night.mp4",
        postHashtags: "#monsterdon",
        followedHashtag: "monsterdon",
      }],
      activeMovieId: "night",
      armedMovieIds: ["night", "missing"],
    });
    const loaded = loadAppState();
    assert.deepEqual(loaded.armedMovieIds, ["night"]);
  });

  it("remembers that setup is finished", () => {
    const first = loadAppState();
    saveAppState({ ...first, setupComplete: true });
    const loaded = loadAppState();
    assert.equal(loaded.setupComplete, true);
  });

  it("returns to a first visit after saved settings are cleared", () => {
    const first = loadAppState();
    saveAppState({ ...first, setupComplete: true });
    clearAppState();
    const loaded = loadAppState();
    assert.equal(loaded.seededExample, true);
    assert.equal(loaded.setupComplete, false);
    assert.equal(loaded.movies[0].id, EXAMPLE_MOVIE_ID);
  });

  it("restores emcee feed cursors and imported shares", () => {
    saveAppState({
      config: { videoName: "Night Feature", videoUrl: "https://example.test/night.mp4" },
      movies: [],
      activeMovieId: null,
      emceePoll: {
        cursors: { Host: { newestId: "30", oldestId: "12", historyComplete: true, fetchedCount: 80 } },
        importedShares: [{ statusId: "10", videoName: "Night Feature" }],
        pendingShares: [],
      },
    });
    const loaded = loadAppState();
    assert.deepEqual(loaded.emceePoll.cursors.host, {
      newestId: "30",
      oldestId: "12",
      historyComplete: true,
      fetchedCount: 80,
    });
    assert.deepEqual(loaded.emceePoll.importedShares, [
      { statusId: "10", videoName: "night feature" },
    ]);
  });
});
