/*
  Live hashtag pane.

  The first page is loaded over REST, then new posts arrive over the
  streaming API. Scrolling down freezes the view so new posts do not yank
  the reader back to the top. Only the newest posts stay in the pane.
*/

import DOMPurify from "dompurify";
import { fetchTagTimeline, hasMastodonConfig, openHashtagStream, verifyConnection } from "./mastodon.js";
import { normalizeHashtag } from "./config.js";

const SANITIZE = {
  ALLOWED_TAGS: ["p", "br", "a", "span"],
  ALLOWED_ATTR: ["href", "class", "rel", "target"],
};

export const FEED_MAX_POSTS = 150;

/** Drop the oldest displayed ids once the live pane is over the cap. */
export function excessFeedIds(orderedIds, max = FEED_MAX_POSTS) {
  return orderedIds.slice(max);
}

/** Keep Mastodon formatting, but drop scripts and unexpected markup. */
function sanitizeStatusHtml(html) {
  return DOMPurify.sanitize(html || "", SANITIZE);
}

function postTime(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleString();
}

export class LiveFeed {
  constructor({ listEl, statusEl, tagEl, jumpEl, reconnectEl, scrollerEl }) {
    this.listEl = listEl;
    this.statusEl = statusEl;
    this.tagEl = tagEl;
    this.jumpEl = jumpEl;
    this.reconnectEl = reconnectEl;
    this.scrollerEl = scrollerEl;
    this.posts = new Map();
    this.stream = null;
    this.streamId = 0;
    this.config = null;
    this.followLatest = true;
    this.scrollerEl.addEventListener("scroll", () => this.onScroll());
    this.jumpEl.addEventListener("click", () => this.jumpToLatest());
    this.reconnectEl.addEventListener("click", () => this.reconnect());
  }

  onScroll() {
    this.followLatest = this.scrollerEl.scrollTop < 24;
    this.jumpEl.classList.toggle("hidden", this.followLatest);
  }

  jumpToLatest() {
    this.scrollerEl.scrollTop = 0;
    this.followLatest = true;
    this.jumpEl.classList.add("hidden");
  }

  setReconnectVisible(visible) {
    this.reconnectEl.classList.toggle("hidden", !visible);
  }

  /** Show that the live stream stopped, and offer a reconnect button. */
  markDisconnected(message) {
    this.statusEl.textContent = message;
    this.setReconnectVisible(true);
  }

  async stop() {
    this.streamId += 1;
    if (this.stream) {
      this.stream.subscription.unsubscribe();
      this.stream.client.close();
      this.stream = null;
    }
  }

  /** Replace the current feed with posts for the configured hashtag. */
  async start(config) {
    this.config = config;
    await this.stop();
    this.setReconnectVisible(false);
    this.posts.clear();
    this.listEl.innerHTML = "";
    const tag = normalizeHashtag(config.followedHashtag);
    this.tagEl.textContent = tag ? `#${tag}` : "#";

    if (!hasMastodonConfig(config) || !tag) {
      this.statusEl.textContent = "Configure Mastodon and a followed hashtag to load the live pane.";
      return;
    }

    this.statusEl.textContent = `Loading #${tag}...`;
    try {
      await this.loadTimeline(config, tag, false);
      await this.connectStream(config, tag);
    } catch (error) {
      this.markDisconnected(error.message || "Could not load the live pane.");
    }
  }

  /** Reload recent posts and open the stream again, keeping posts already shown. */
  async reconnect() {
    const config = this.config;
    const tag = normalizeHashtag(config?.followedHashtag);
    if (!hasMastodonConfig(config) || !tag) {
      this.statusEl.textContent = "Configure Mastodon and a followed hashtag to load the live pane.";
      this.setReconnectVisible(false);
      return;
    }

    this.setReconnectVisible(false);
    this.statusEl.textContent = "Reconnecting...";
    await this.stop();
    try {
      await this.loadTimeline(config, tag, true);
      await this.connectStream(config, tag);
    } catch (error) {
      this.markDisconnected(error.message || "Could not reconnect the live pane.");
    }
  }

  async loadTimeline(config, tag, keepExisting) {
    const statuses = await fetchTagTimeline(config, tag);
    if (keepExisting) {
      for (const status of [...statuses].reverse()) {
        this.upsert(status, !this.posts.has(status.id));
      }
    } else {
      for (const status of statuses) this.upsert(status, false);
    }
    this.statusEl.textContent = this.posts.size ? "" : `No recent posts for #${tag}.`;
  }

  async connectStream(config, tag) {
    const { instance } = await verifyConnection(config);
    this.stream = await this.openStream(config, tag, instance);
    this.consume(this.stream.subscription, this.streamId);
  }

  /** Try once, wait briefly, then try the socket one more time. */
  async openStream(config, tag, instance) {
    try {
      return await openHashtagStream(config, tag, instance);
    } catch (error) {
      await new Promise((resolve) => setTimeout(resolve, 1200));
      return openHashtagStream(config, tag, instance);
    }
  }

  async consume(subscription, streamId) {
    try {
      for await (const event of subscription) {
        if (streamId !== this.streamId) return;
        if (event.event === "update") this.upsert(event.payload, true);
        if (event.event === "status.update") this.upsert(event.payload, false);
        if (event.event === "delete") this.remove(event.payload);
      }
    } catch {
      // The stream ended or the socket failed. The button below lets the user try again.
    }
    if (streamId === this.streamId) this.markDisconnected("Live stream disconnected.");
  }

  /**
   * Insert or replace a post.
   * isNew means a live stream update, which belongs at the top.
   * The initial page is appended in the order Mastodon returns it.
   */
  upsert(status, isNew) {
    const current = status.reblog || status;
    this.posts.set(status.id, status);
    const existing = this.listEl.querySelector(`[data-id="${status.id}"]`);
    const node = this.render(status, current);
    if (existing) {
      existing.replaceWith(node);
    } else if (isNew) {
      this.listEl.prepend(node);
    } else {
      this.listEl.append(node);
    }
    if (this.followLatest) this.scrollerEl.scrollTop = 0;
    if (this.statusEl.textContent.startsWith("No recent")) this.statusEl.textContent = "";
    this.trim();
  }

  remove(id) {
    this.posts.delete(id);
    this.listEl.querySelector(`[data-id="${id}"]`)?.remove();
  }

  /** Keep the newest posts and free the older ones. */
  trim() {
    const orderedIds = [...this.listEl.children].map((node) => node.dataset.id);
    for (const id of excessFeedIds(orderedIds)) this.remove(id);
  }

  render(status, current) {
    const article = document.createElement("article");
    article.className = "feed-post";
    article.dataset.id = status.id;
    const account = current.account || {};
    const header = document.createElement("header");
    const name = document.createElement("span");
    const displayName = account.displayName || account.username || "unknown";
    name.textContent = `${displayName} · @${account.acct || ""}`;
    const time = document.createElement("time");
    time.textContent = postTime(current.createdAt);
    header.append(name, time);

    const content = document.createElement("div");
    content.className = "content";
    content.innerHTML = sanitizeStatusHtml(current.content);
    article.append(header, content);
    for (const media of current.mediaAttachments || []) {
      const src = media.previewUrl || media.url;
      if (!src) continue;
      if (current.sensitive) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "reveal-btn";
        button.textContent = "Show sensitive image";
        button.addEventListener("click", () => {
          const img = document.createElement("img");
          img.src = src;
          img.alt = media.description || "";
          button.replaceWith(img);
        });
        article.append(button);
      } else {
        const img = document.createElement("img");
        img.src = src;
        img.alt = media.description || "";
        article.append(img);
      }
    }
    return article;
  }
}
