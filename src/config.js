/*
  Saved settings and small helpers used by the player, feed, and composer.

  The config lives in localStorage so the page can run without a backend.
  The access token is only sent to the Mastodon server the user configures.
*/

import { emptyEmceePoll, normalizeEmceePoll } from "./emcee-poll.js";

export const SAMPLE_VIDEO_URL =
  "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4";
export const SAMPLE_VIDEO_NAME = "MDN sample flower";
export const EXAMPLE_MOVIE_ID = "big-buck-bunny";
export const EXAMPLE_MOVIE_NAME = "Big Buck Bunny";
export const EXAMPLE_MOVIE_URL = "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8";
export const EXAMPLE_MOVIE_HASHTAG = "#monsterodeon_testing";
export const STORAGE_KEY = "monsterodeon.config";

export const DEFAULT_CONFIG = {
  videoUrl: "",
  videoName: "",
  captureKey: "c",
  resyncKey: "r",
  screenshotSize: "regular",
  jpegQuality: 0.85,
  mastodonServer: "",
  accessToken: "",
  postHashtags: "#monsterdon",
  followedHashtag: "monsterdon",
  visibility: "public",
  sensitive: false,
  contentWarning: "",
  startAt: "",
  timeZone: "",
  emcees: "",
};

export const MOVIE_FIELDS = [
  "videoUrl",
  "videoName",
  "postHashtags",
  "followedHashtag",
  "visibility",
  "sensitive",
  "contentWarning",
  "startAt",
  "timeZone",
];

export const NEW_MOVIE_VALUE = "";

/** Fields that belong to one saved movie, not to the user account. */
export function movieFromConfig(config) {
  const movie = {};
  for (const key of MOVIE_FIELDS) movie[key] = config[key];
  return movie;
}

export function blankMovie() {
  return movieFromConfig(DEFAULT_CONFIG);
}

/** Saved example movie added the first time the page opens. */
export function exampleMovie() {
  return normalizeMovie({
    id: EXAMPLE_MOVIE_ID,
    videoName: EXAMPLE_MOVIE_NAME,
    videoUrl: EXAMPLE_MOVIE_URL,
    postHashtags: EXAMPLE_MOVIE_HASHTAG,
    followedHashtag: EXAMPLE_MOVIE_HASHTAG,
  });
}

function firstRunState() {
  return {
    config: { ...DEFAULT_CONFIG },
    movies: [exampleMovie()],
    activeMovieId: null,
    armedMovieIds: [],
    emceePoll: emptyEmceePoll(),
    tagsSanitized: false,
    seededExample: true,
    setupComplete: false,
  };
}

function normalizeMovie(movie) {
  const normalized = {
    id: movie.id || crypto.randomUUID(),
    ...blankMovie(),
    ...movieFromConfig({ ...DEFAULT_CONFIG, ...movie }),
  };
  normalized.postHashtags = sanitizePostHashtags(normalized.postHashtags);
  normalized.followedHashtag = sanitizeFollowedHashtag(normalized.followedHashtag);
  return normalized;
}

function movieLabel(movie) {
  return String(movie.videoName || "").trim() || "Untitled video";
}

/**
 * Load saved settings and the list of movie configurations.
 * Older saves stored one movie in the flat config object; that movie is
 * migrated into the list the first time it is loaded.
 */
export function loadAppState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return firstRunState();
    const saved = JSON.parse(raw);
    const sourceMovies = Array.isArray(saved.movies) ? saved.movies : [];
    const movies = sourceMovies.map(normalizeMovie);

    if (!movies.length && (saved.videoUrl || saved.videoName)) {
      movies.push(normalizeMovie(saved));
    }

    const tagsSanitized = movies.some((movie, index) => {
      const source = sourceMovies[index] || saved;
      return (
        String(source.postHashtags ?? movie.postHashtags) !== movie.postHashtags ||
        String(source.followedHashtag ?? movie.followedHashtag) !== movie.followedHashtag
      );
    });

    const activeMovieId = movies.some((movie) => movie.id === saved.activeMovieId)
      ? saved.activeMovieId
      : Object.hasOwn(saved, "activeMovieId") && saved.activeMovieId == null
        ? null
        : movies[0]?.id || null;
    const activeMovie = movies.find((movie) => movie.id === activeMovieId);
    const config = {
      ...DEFAULT_CONFIG,
      ...saved,
      ...(activeMovie ? movieFromConfig(activeMovie) : blankMovie()),
      captureKey: "c",
      resyncKey: "r",
    };
    delete config.movies;
    delete config.activeMovieId;
    delete config.username;
    delete config.screenshotHeight;
    config.screenshotSize = migrateScreenshotSize(saved);
    delete config.screenshotSizeNames;
    config.postHashtags = sanitizePostHashtags(config.postHashtags);
    config.followedHashtag = sanitizeFollowedHashtag(config.followedHashtag);
    const movieIds = new Set(movies.map((movie) => movie.id));
    const armedMovieIds = Array.isArray(saved.armedMovieIds)
      ? saved.armedMovieIds.filter((id) => movieIds.has(id))
      : [];
    delete config.armedMovieIds;
    const emceePoll = normalizeEmceePoll(saved.emceePoll);
    delete config.emceePoll;
    // Missing setupComplete means an existing save from before the wizard.
    const setupComplete = saved.setupComplete !== false;
    delete config.setupComplete;
    return { config, movies, activeMovieId, armedMovieIds, emceePoll, tagsSanitized, seededExample: false, setupComplete };
  } catch {
    return {
      config: { ...DEFAULT_CONFIG },
      movies: [],
      activeMovieId: null,
      armedMovieIds: [],
      emceePoll: emptyEmceePoll(),
      tagsSanitized: false,
      seededExample: false,
      setupComplete: true,
    };
  }
}

/** Drop saved settings so the next load is a first visit. */
export function clearAppState() {
  localStorage.removeItem(STORAGE_KEY);
}

export function saveAppState({ config, movies, activeMovieId, armedMovieIds, emceePoll, setupComplete = true }) {
  const saved = {
    ...config,
    captureKey: "c",
    resyncKey: "r",
    movies: (movies || []).map((movie) => ({
      ...movie,
      postHashtags: sanitizePostHashtags(movie.postHashtags),
      followedHashtag: sanitizeFollowedHashtag(movie.followedHashtag),
    })),
    activeMovieId,
    armedMovieIds: [...(armedMovieIds || [])],
    emceePoll: normalizeEmceePoll(emceePoll),
    setupComplete: setupComplete !== false,
  };
  saved.postHashtags = sanitizePostHashtags(saved.postHashtags);
  saved.followedHashtag = sanitizeFollowedHashtag(saved.followedHashtag);
  delete saved.username;
  delete saved.screenshotHeight;
  saved.screenshotSize = normalizeScreenshotSize(saved.screenshotSize);
  saved.screenshotSizeNames = 2;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
}

export const SCREENSHOT_SIZES = {
  big: 1080,
  regular: 640,
  small: 566,
};

/** Unknown or blank screenshot sizes fall back to regular. */
export function normalizeScreenshotSize(value) {
  return Object.hasOwn(SCREENSHOT_SIZES, value) ? value : "regular";
}

/**
 * Earlier saves used small for 640 pixels and very-small for 566 pixels.
 * Those names are rewritten once. Later saves keep small at 566 pixels.
 */
export function migrateScreenshotSize(saved) {
  if (saved?.screenshotSizeNames === 2) return normalizeScreenshotSize(saved.screenshotSize);
  if (saved?.screenshotSize === "very-small") return "small";
  if (saved?.screenshotSize === "big") return "big";
  return "regular";
}

/**
 * Width and height for a captured frame. The image is scaled down to the
 * selected maximum width and is never scaled up.
 */
export function screenshotOutputSize(nativeWidth, nativeHeight, size) {
  const width = Math.max(1, Math.round(Number(nativeWidth) || 1));
  const height = Math.max(1, Math.round(Number(nativeHeight) || 1));
  const maxWidth = SCREENSHOT_SIZES[normalizeScreenshotSize(size)];
  if (width <= maxWidth) return { width, height };
  return {
    width: maxWidth,
    height: Math.max(1, Math.round((height / width) * maxWidth)),
  };
}

export function findMovieByName(movies, name, exceptId = null) {
  const wanted = String(name || "").trim().toLowerCase();
  return movies.find(
    (movie) => movie.id !== exceptId && movieLabel(movie).toLowerCase() === wanted,
  );
}

/** A saved or shared movie needs both a video name and a video URL. */
export function movieHasNameAndUrl(movie) {
  return Boolean(String(movie?.videoName || "").trim() && String(movie?.videoUrl || "").trim());
}

/**
 * A shared movie may be imported only when no saved movie already uses
 * that video name. Matching ignores case and surrounding spaces.
 * An existing movie is never overwritten.
 */
export function shouldImportSharedMovie(movies, movie) {
  const name = String(movie?.videoName || "").trim();
  if (!name) return false;
  return !findMovieByName(movies, name);
}

/**
 * Append a shared movie only when its video name is new.
 * Existing movies stay unchanged, and the imported movie gets a fresh id.
 */
export function addImportedMovie(movies, movie, id) {
  if (!shouldImportSharedMovie(movies, movie)) {
    return { movies, saved: null };
  }
  const saved = {
    ...movie,
    id: id || crypto.randomUUID(),
    videoName: String(movie.videoName || "").trim(),
  };
  return { movies: [...movies, saved], saved };
}

export { movieLabel };

/** Keep only letters, numbers, and underscores in a tag name. */
export function sanitizeHashtagName(value) {
  return String(value || "").replace(/[^A-Za-z0-9_]/g, "");
}

/**
 * Clean one tag. A leading # is kept when the user typed one.
 * An empty name after sanitizing is dropped.
 */
export function sanitizeHashtagToken(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  const hashed = raw.startsWith("#");
  const name = sanitizeHashtagName(hashed ? raw.slice(1) : raw);
  if (!name) return "";
  return hashed ? `#${name}` : name;
}

/** Clean a posting-hashtag list and separate the kept tags with spaces. */
export function sanitizePostHashtags(value) {
  return String(value || "")
    .split(/[\s,]+/)
    .map((tag) => sanitizeHashtagToken(tag))
    .filter(Boolean)
    .join(" ");
}

/** Clean the single followed hashtag. */
export function sanitizeFollowedHashtag(value) {
  return sanitizeHashtagToken(value);
}

/** Turn "#Monsterdon" or "monsterdon" into "monsterdon" for API calls. */
export function normalizeHashtag(value) {
  return sanitizeHashtagName(String(value || "").trim().replace(/^#/, "")).toLowerCase();
}

/** Split a textarea of tags into a list that always starts with "#". */
export function parseHashtagList(value) {
  return sanitizePostHashtags(value)
    .split(/\s+/)
    .filter(Boolean)
    .map((tag) => (tag.startsWith("#") ? tag : `#${tag}`));
}

/**
 * Append configured default tags that the user has not already typed.
 * Matching is case-insensitive so "#Monsterdon" is not added twice.
 */
export function appendHashtags(text, hashtags) {
  const existing = new Set(
    (text.match(/#[\w]+/g) || []).map((tag) => tag.toLowerCase()),
  );
  const missing = parseHashtagList(hashtags).filter(
    (tag) => !existing.has(tag.toLowerCase()),
  );
  if (!missing.length) return text.trim();
  return `${text.trim()}${text.trim() ? "\n\n" : ""}${missing.join(" ")}`.trim();
}

/** Use the sample video until the user saves a URL. */
export function activeVideo(config) {
  return {
    url: config.videoUrl.trim() || SAMPLE_VIDEO_URL,
    name: config.videoName.trim() || (config.videoUrl.trim() ? "Untitled video" : SAMPLE_VIDEO_NAME),
  };
}
