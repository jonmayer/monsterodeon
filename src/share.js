/*
  Movie-configuration share posts.

  A share is a normal Mastodon post tagged #monsterodeon. The body is a
  short list of "key: value" lines so a person can read it and the app
  can parse it. version lets a later release change the format.
*/

import { formatZonedStart, parseSharedStart, parseStartAt } from "./time.js";

export const SHARE_VERSION = 1;
export const SHARE_HASHTAG = "monsterodeon";

const SHARE_KEYS = [
  "version",
  "videoName",
  "videoUrl",
  "postHashtags",
  "followedHashtag",
  "visibility",
  "sensitive",
  "contentWarning",
  "startTime",
  "timeZone",
  "startAt",
];

/** Build the pre-formatted post shown by the Share button. */
export function formatMovieShare(movie) {
  const lines = [
    `#${SHARE_HASHTAG}`,
    "",
    `version: ${SHARE_VERSION}`,
    `videoName: ${String(movie.videoName || "").trim()}`,
    `videoUrl: ${String(movie.videoUrl || "").trim()}`,
    `postHashtags: ${String(movie.postHashtags || "").trim()}`,
    `followedHashtag: ${String(movie.followedHashtag || "").trim().replace(/^#/, "")}`,
    `visibility: ${movie.visibility || "public"}`,
    `sensitive: ${movie.sensitive ? "true" : "false"}`,
    `contentWarning: ${String(movie.contentWarning || "").trim()}`,
  ];

  const startMs = parseStartAt(movie.startAt);
  const timeZone = String(movie.timeZone || "").trim();
  if (startMs !== null && timeZone) {
    const local = formatZonedStart(startMs, timeZone);
    lines.push(`startTime: ${local.date} ${local.time}`);
    lines.push(`timeZone: ${timeZone}`);
    lines.push(`startAt: ${new Date(startMs).toISOString()}`);
  }

  return lines.join("\n");
}

/** Turn Mastodon HTML into plain text while keeping line breaks. */
export function htmlToPlainText(html) {
  return String(html || "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

function parseBoolean(value) {
  return /^(true|yes|1)$/i.test(String(value || "").trim());
}

/**
 * Parse a share post. Returns null when the post is not a version 1
 * Monsterodeon movie configuration.
 */
export function parseMovieShare(text) {
  const plain = String(text || "");
  if (!/(^|\s)#monsterodeon\b/i.test(plain)) return null;

  const fields = {};
  for (const line of plain.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z][A-Za-z0-9]*)\s*:\s*(.*)$/);
    if (!match) continue;
    const key = SHARE_KEYS.find((item) => item.toLowerCase() === match[1].toLowerCase());
    if (key) fields[key] = match[2].trim();
  }

  if (String(fields.version || "") !== String(SHARE_VERSION)) return null;
  const videoName = String(fields.videoName || "").trim();
  if (!videoName) return null;

  const visibility = ["public", "unlisted", "private", "direct"].includes(fields.visibility)
    ? fields.visibility
    : "public";

  return {
    videoName,
    videoUrl: fields.videoUrl || "",
    postHashtags: fields.postHashtags || "",
    followedHashtag: String(fields.followedHashtag || "").replace(/^#/, ""),
    visibility,
    sensitive: parseBoolean(fields.sensitive),
    contentWarning: fields.contentWarning || "",
    ...parseSharedStart(fields),
  };
}

/** Split the Emcees field into Mastodon account addresses. */
export function parseEmceeList(value) {
  return String(value || "")
    .split(/[\s,]+/)
    .map((account) => account.trim().replace(/^@/, ""))
    .filter(Boolean);
}
