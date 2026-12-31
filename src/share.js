/*
  Movie-configuration share posts.

  A share is a normal Mastodon post tagged #monsterodeon. The body starts
  with that hashtag so Mastodon tags the post, then a short list of
  "key: value" lines so a person can read it and the app can parse it.
  version lets a later release change the format.
*/

import { sanitizeFollowedHashtag, sanitizePostHashtags } from "./config.js";
import { formatZonedStart, parseSharedStart, parseStartAt } from "./time.js";

export const SHARE_VERSION = 1;
export const SHARE_HASHTAG = "monsterodeon";
/** Long enough for a full share, including a long video URL, and short enough to bound import work. */
export const SHARE_POST_MAX_LENGTH = 4000;
export const IMPORTED_NAME_MAX = 100;
export const IMPORTED_WARNING_MAX = 300;
export const IMPORTED_URL_MAX = 2048;

const CONTROL_OR_BIDI = /[\u0000-\u001F\u007F-\u009F\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g;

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

/** Default title for a shared movie configuration. */
export function formatMovieShareWarning(movie) {
  const name = String(movie.videoName || "").trim();
  return `#${SHARE_HASHTAG} configuration for "${name}"`;
}

/** Remove # so a share body does not create extra Mastodon tags. */
function stripShareHashes(value) {
  return String(value || "").trim().replace(/#/g, "");
}

/** Put a leading # back on one hashtag value. */
function restoreHashtag(value) {
  const tag = stripShareHashes(value);
  return tag ? `#${tag}` : "";
}

/** Put a leading # back on each posting hashtag. */
function restoreHashtagList(value) {
  return String(value || "")
    .split(/[\s,]+/)
    .map((tag) => restoreHashtag(tag))
    .filter(Boolean)
    .join(" ");
}

/** Build the key-value body shown by the Share button. */
export function formatMovieShare(movie) {
  const lines = [
    `#${SHARE_HASHTAG}`,
    `version: ${SHARE_VERSION}`,
    `videoName: ${stripShareHashes(movie.videoName)}`,
    `videoUrl: ${stripShareHashes(String(movie.videoUrl || "").trim())}`,
    `postHashtags: ${stripShareHashes(movie.postHashtags)}`,
    `followedHashtag: ${stripShareHashes(movie.followedHashtag)}`,
    `visibility: ${stripShareHashes(movie.visibility || "public")}`,
    `sensitive: ${movie.sensitive ? "true" : "false"}`,
    `contentWarning: ${stripShareHashes(movie.contentWarning)}`,
  ];

  const startMs = parseStartAt(movie.startAt);
  const timeZone = stripShareHashes(movie.timeZone);
  if (startMs !== null && timeZone) {
    const local = formatZonedStart(startMs, timeZone);
    lines.push(`startTime: ${stripShareHashes(`${local.date} ${local.time}`)}`);
    lines.push(`timeZone: ${timeZone}`);
    lines.push(`startAt: ${stripShareHashes(new Date(startMs).toISOString())}`);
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

/**
 * Keep a share post within SHARE_POST_MAX_LENGTH.
 * If the cut falls inside a line, that partial line is dropped.
 */
export function truncateSharePost(text) {
  const plain = String(text || "");
  if (plain.length <= SHARE_POST_MAX_LENGTH) return plain;
  const cut = plain.slice(0, SHARE_POST_MAX_LENGTH);
  const lastBreak = Math.max(cut.lastIndexOf("\n"), cut.lastIndexOf("\r"));
  return (lastBreak >= 0 ? cut.slice(0, lastBreak) : cut).trim();
}

function parseBoolean(value) {
  return /^(true|yes|1)$/i.test(String(value || "").trim());
}

/** Drop control and bidi characters, then cap the length. */
export function sanitizeImportedText(value, maxLength) {
  return String(value || "").replace(CONTROL_OR_BIDI, "").trim().slice(0, maxLength);
}

function ipv4Parts(host) {
  const parts = host.split(".");
  if (parts.length !== 4) return null;
  const nums = parts.map((part) => (/^\d+$/.test(part) ? Number(part) : NaN));
  if (nums.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return null;
  return nums;
}

function isPrivateIPv4(host) {
  const nums = ipv4Parts(host);
  if (!nums) return false;
  const [a, b] = nums;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  return false;
}

function expandIPv6(host) {
  const lower = host.toLowerCase();
  if (lower.includes(".")) return null;
  const halves = lower.split("::");
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(":") : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  if (halves.length === 1 && head.length !== 8) return null;
  const missing = 8 - head.length - tail.length;
  if (missing < 0) return null;
  const groups = [...head, ...Array(missing).fill("0"), ...tail];
  if (groups.length !== 8) return null;
  return groups.map((group) => parseInt(group || "0", 16));
}

function mappedIPv4(groups) {
  if (!groups || groups.length !== 8) return "";
  const mapped = groups.slice(0, 5).every((part) => part === 0) && groups[5] === 0xffff;
  if (!mapped) return "";
  return [
    groups[6] >> 8,
    groups[6] & 0xff,
    groups[7] >> 8,
    groups[7] & 0xff,
  ].join(".");
}

function isPrivateIPv6(host) {
  const groups = expandIPv6(host);
  if (!groups || groups.some((part) => !Number.isInteger(part) || part < 0 || part > 0xffff)) return false;
  const mapped = mappedIPv4(groups);
  if (mapped) return isPrivateIPv4(mapped);
  const loopback = groups.slice(0, 7).every((part) => part === 0) && (groups[7] === 0 || groups[7] === 1);
  if (loopback) return true;
  const first = groups[0];
  if ((first & 0xfe00) === 0xfc00) return true;
  if ((first & 0xffc0) === 0xfe80) return true;
  return false;
}

/** Hostname from a video URL, without brackets or a trailing dot. */
export function importedHostname(value) {
  let url;
  try {
    url = new URL(String(value || "").trim());
  } catch {
    return "";
  }
  let host = String(url.hostname || "").replace(/^\[|\]$/g, "").toLowerCase();
  while (host.endsWith(".")) host = host.slice(0, -1);
  return host;
}

export function isPrivateAddress(address) {
  const host = String(address || "").replace(/^\[|\]$/g, "").toLowerCase();
  if (!host) return true;
  if (ipv4Parts(host)) return isPrivateIPv4(host);
  if (host.includes(":")) {
    const dotted = host.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
    if (dotted) return isPrivateIPv4(dotted[1]);
    const groups = expandIPv6(host);
    if (!groups || groups.some((part) => !Number.isInteger(part) || part < 0 || part > 0xffff)) return true;
    return isPrivateIPv6(host);
  }
  return false;
}

function isBlockedImportHost(hostname) {
  const host = String(hostname || "").replace(/^\[|\]$/g, "").toLowerCase().replace(/\.+$/, "");
  if (!host || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local")) return true;
  return isPrivateAddress(host);
}

/**
 * Keep an imported video URL only when it is https, has a public host,
 * and carries no embedded credentials.
 */
export function sanitizeImportedVideoUrl(value) {
  const raw = String(value || "").trim();
  if (!raw || raw.length > IMPORTED_URL_MAX || /\s/.test(raw)) return "";
  let url;
  try {
    url = new URL(raw);
  } catch {
    return "";
  }
  if (url.protocol !== "https:" || url.username || url.password) return "";
  const host = importedHostname(url.href);
  if (!host || isBlockedImportHost(host)) return "";
  return url.href;
}

const DOH_RESOLVERS = [
  "https://cloudflare-dns.com/dns-query",
  "https://dns.google/resolve",
];

async function queryDoh(endpoint, hostname, type) {
  const url = `${endpoint}?name=${encodeURIComponent(hostname)}&type=${type}`;
  const response = await fetch(url, {
    headers: { Accept: "application/dns-json" },
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error("DNS lookup failed.");
  const body = await response.json();
  if (body.Status !== 0 && body.Status !== 3) throw new Error("DNS lookup failed.");
  const wanted = type === "AAAA" ? 28 : 1;
  return (body.Answer || [])
    .filter((record) => record.type === wanted)
    .map((record) => String(record.data || "").trim())
    .filter(Boolean);
}

/** Resolve a hostname to A and AAAA addresses. IP literals are returned as-is. */
export async function resolveHostAddresses(hostname) {
  const host = String(hostname || "").replace(/^\[|\]$/g, "").toLowerCase().replace(/\.+$/, "");
  if (!host) return [];
  if (ipv4Parts(host) || host.includes(":")) return [host];
  let lastError = null;
  for (const endpoint of DOH_RESOLVERS) {
    try {
      const [a, aaaa] = await Promise.all([
        queryDoh(endpoint, host, "A"),
        queryDoh(endpoint, host, "AAAA"),
      ]);
      return [...a, ...aaaa];
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError || new Error("DNS lookup failed.");
}

/**
 * Resolve the imported video hostname and accept it only when every
 * address is outside the private blocks, including localhost.
 */
export async function importedMovieHostIsPublic(movie, resolveHost = resolveHostAddresses) {
  const raw = String(movie?.videoUrl || "").trim();
  if (!raw) return true;
  const videoUrl = sanitizeImportedVideoUrl(raw);
  if (!videoUrl) return false;
  const host = importedHostname(videoUrl);
  if (!host || isBlockedImportHost(host)) return false;
  let addresses;
  try {
    addresses = await resolveHost(host);
  } catch {
    return false;
  }
  if (!Array.isArray(addresses) || !addresses.length) return false;
  return addresses.every((address) => !isPrivateAddress(address) && !isBlockedImportHost(address));
}

/** Lines shown beside an imported share before the user confirms it. */
export function formatImportDetails(movie) {
  const start = movie.startAt
    ? `Start: ${movie.startAt}${movie.timeZone ? ` ${movie.timeZone}` : ""}`
    : "Start: none";
  return [
    `URL: ${movie.videoUrl || "sample movie"}`,
    start,
    `Followed: ${movie.followedHashtag || "none"}`,
    `Posting: ${movie.postHashtags || "none"}`,
    `Visibility: ${movie.visibility || "public"}`,
    `Sensitive: ${movie.sensitive ? "yes" : "no"}`,
    `Warning: ${movie.contentWarning || "none"}`,
  ];
}

/**
 * Turn pasted or posted share text into plain text, then parse it.
 * HTML line breaks are kept, and the post is truncated before parsing.
 */
export function parseImportedShareText(text) {
  return parseMovieShare(truncateSharePost(htmlToPlainText(text)));
}

/**
 * Parse a share post. Returns null when the post is not a version 1
 * Monsterodeon movie configuration.
 */
export function parseMovieShare(text) {
  const plain = truncateSharePost(text);
  const lines = plain.split(/\r?\n/);
  const versionIndex = lines.findIndex((line) => /^\s*version\s*:/i.test(line));
  if (versionIndex < 0) return null;

  const fields = {};
  for (const line of lines.slice(versionIndex)) {
    const match = line.match(/^\s*([A-Za-z][A-Za-z0-9]*)\s*:\s*(.*)$/);
    if (!match) continue;
    const key = SHARE_KEYS.find((item) => item.toLowerCase() === match[1].toLowerCase());
    if (!key || Object.hasOwn(fields, key)) continue;
    fields[key] = match[2].trim();
  }

  if (String(fields.version || "") !== String(SHARE_VERSION)) return null;
  const videoName = sanitizeImportedText(fields.videoName, IMPORTED_NAME_MAX);
  if (!videoName) return null;

  const rawUrl = String(fields.videoUrl || "").trim();
  const videoUrl = rawUrl ? sanitizeImportedVideoUrl(rawUrl) : "";
  if (rawUrl && !videoUrl) return null;

  const visibility = ["public", "unlisted", "private", "direct"].includes(fields.visibility)
    ? fields.visibility
    : "public";

  return {
    videoName,
    videoUrl,
    postHashtags: sanitizePostHashtags(restoreHashtagList(fields.postHashtags)),
    followedHashtag: sanitizeFollowedHashtag(restoreHashtag(fields.followedHashtag)),
    visibility,
    sensitive: parseBoolean(fields.sensitive),
    contentWarning: sanitizeImportedText(fields.contentWarning, IMPORTED_WARNING_MAX),
    ...parseSharedStart(fields),
  };
}

/** Mastodon acct, without a leading @. */
export function accountAcct(account) {
  return String(account?.acct || account?.username || "")
    .trim()
    .replace(/^@/, "");
}

/**
 * Label for a share found while polling. Boosts keep the original author,
 * and also name the emcee who boosted the post.
 */
export function formatShareSourceLabel(authorAccount, boosterAccount = null) {
  const author = accountAcct(authorAccount);
  const booster = accountAcct(boosterAccount);
  const authorLabel = author ? `@${author}` : "unknown account";
  if (booster && booster.toLowerCase() !== author.toLowerCase()) {
    return `${authorLabel}, boosted by @${booster}`;
  }
  return authorLabel;
}

/** Split the Emcees field into Mastodon account addresses. */
export function parseEmceeList(value) {
  return String(value || "")
    .split(/[\s,]+/)
    .map((account) => account.trim().replace(/^@/, ""))
    .filter(Boolean);
}
