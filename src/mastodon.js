/*
  Thin wrapper around masto.js.

  The browser talks to the user's Mastodon server directly. Mastodon allows
  CORS on /api/*, so no app backend is required. The token needs read and
  write scopes.
*/

import { createRestAPIClient, createStreamingAPIClient } from "masto";
import { normalizeHashtag } from "./config.js";

function normalizeServer(url) {
  return String(url || "").trim().replace(/\/+$/, "");
}

export function hasMastodonConfig(config) {
  return Boolean(normalizeServer(config.mastodonServer) && config.accessToken.trim());
}

export function createClients(config) {
  const url = normalizeServer(config.mastodonServer);
  const accessToken = config.accessToken.trim();
  const rest = createRestAPIClient({ url, accessToken, mediaTimeout: 60000 });
  return { rest, url, accessToken };
}

/**
 * Confirm the token works. The token itself identifies the account.
 * Also returns the instance record, which includes the streaming URL and
 * the status character limit.
 */
export async function verifyConnection(config) {
  const { rest } = createClients(config);
  const account = await rest.v1.accounts.verifyCredentials();
  let instance;
  try {
    instance = await rest.v2.instance.fetch();
  } catch {
    instance = await rest.v1.instance.fetch();
  }
  return { account, instance };
}

/** Resolve an emcee address such as host or host@server to an account. */
export async function lookupAccount(config, acct) {
  const { rest } = createClients(config);
  return rest.v1.accounts.lookup({ acct: String(acct || "").replace(/^@/, "") });
}

/**
 * Load one page of an account's posts, including boosts.
 * tagged asks Mastodon for one hashtag, so older matching posts can be
 * reached with maxId instead of stopping at the latest untagged page.
 * Callers still cap how many posts one emcee poll may fetch.
 */
export async function fetchAccountStatuses(config, accountId, {
  tagged,
  maxId,
  sinceId,
  limit = 40,
} = {}) {
  const { rest } = createClients(config);
  return rest.v1.accounts.$select(accountId).statuses.list({
    limit,
    excludeReplies: true,
    tagged,
    maxId,
    sinceId,
  });
}

/** Load one larger first page. Older pages are not fetched. */
export async function fetchTagTimeline(config, tag) {
  const { rest } = createClients(config);
  const hashtag = normalizeHashtag(tag);
  return rest.v1.timelines.tag.$select(hashtag).list({ limit: 40 });
}

/**
 * Subscribe to new posts for a hashtag.
 * retry: 1 means the socket reconnects once if it drops.
 */
export async function openHashtagStream(config, tag, instance) {
  const streamingApiUrl =
    instance?.configuration?.urls?.streaming ||
    `${normalizeServer(config.mastodonServer).replace(/^http/, "ws")}/api/v1/streaming`;
  const client = createStreamingAPIClient({
    streamingApiUrl,
    accessToken: config.accessToken.trim(),
    retry: 1,
  });
  const subscription = client.hashtag.subscribe({ tag: normalizeHashtag(tag) });
  return { client, subscription };
}

/**
 * Post text, or upload a JPEG and then post it.
 * The same Idempotency-Key is reused if the user retries, so a second click
 * does not create a duplicate status.
 */
export async function publishStatus(config, { text, blob, altText, visibility, sensitive, spoilerText, idempotencyKey }) {
  const { rest } = createClients(config);
  const meta = {
    requestInit: {
      headers: {
        "Idempotency-Key": idempotencyKey,
      },
    },
  };

  let mediaIds;
  if (blob) {
    const media = await rest.v2.media.create({
      file: blob,
      description: altText,
    });
    mediaIds = [media.id];
  }

  const params = {
    status: text,
    visibility,
    sensitive,
    spoilerText: spoilerText || undefined,
  };
  if (mediaIds) params.mediaIds = mediaIds;
  return rest.v1.statuses.create(params, meta);
}
