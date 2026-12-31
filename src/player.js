/*
  Video loading and time formatting.

  MP4 and WebM play natively. HLS (.m3u8) uses hls.js because Chrome and
  Firefox do not play those playlists in a plain <video> element.
  The video element is always loaded with crossorigin="anonymous" so a
  later canvas capture can read its pixels.
*/

import Hls from "hls.js";

const PLAYABLE_TIMEOUT_MS = 15000;

/** Format seconds as HH:MM:SS. Negative values keep the minus sign. */
export function formatTimestamp(totalSeconds) {
  if (!Number.isFinite(totalSeconds)) return "--:--:--";
  const sign = totalSeconds < 0 ? "-" : "";
  const abs = Math.abs(totalSeconds);
  const hours = Math.floor(abs / 3600);
  const minutes = Math.floor((abs % 3600) / 60);
  const seconds = Math.floor(abs % 60);
  return `${sign}${[hours, minutes, seconds].map((n) => String(n).padStart(2, "0")).join(":")}`;
}

/**
 * Format skew for the readout.
 * Values under half a second display as zero so resync looks settled.
 */
export function formatSkew(seconds) {
  if (!Number.isFinite(seconds)) return "unavailable";
  const formatted = formatTimestamp(Math.abs(seconds));
  if (Math.abs(seconds) < 0.5) return "00:00:00";
  return `${seconds > 0 ? "+" : "-"}${formatted}`;
}

export function isHlsUrl(url) {
  return /\.m3u8($|\?)/i.test(url);
}

export class Player {
  constructor(video) {
    this.video = video;
    this.hls = null;
  }

  destroyHls() {
    if (this.hls) {
      this.hls.destroy();
      this.hls = null;
    }
  }

  /**
   * Replace the current source and start buffering immediately.
   * Resolves once an HLS manifest is parsed. Progressive files start loading
   * and resolve without waiting for the first frame.
   *
   * The element is reset before a new source is attached. hls.js plays
   * through a MediaSource blob URL, and calling load() after that attach
   * can revoke the blob and leave the element with a format error.
   */
  async load(url) {
    this.destroyHls();
    this.video.pause();
    this.video.removeAttribute("src");
    this.video.crossOrigin = "anonymous";
    this.video.preload = "auto";
    this.video.load();

    if (isHlsUrl(url)) {
      if (Hls.isSupported()) {
        this.hls = new Hls({
          enableWorker: true,
          xhrSetup(xhr) {
            xhr.withCredentials = false;
          },
        });
        await new Promise((resolve, reject) => {
          this.hls.on(Hls.Events.MANIFEST_PARSED, resolve);
          this.hls.on(Hls.Events.ERROR, (_, data) => {
            if (data.fatal) reject(new Error(data.details || "HLS playback failed"));
          });
          this.hls.loadSource(url);
          this.hls.attachMedia(this.video);
        });
        return;
      }
      if (this.video.canPlayType("application/vnd.apple.mpegurl")) {
        this.video.src = url;
        this.video.load();
        return;
      }
      throw new Error("This browser cannot play HLS.");
    }

    this.video.src = url;
    this.video.load();
  }

  /** Seek by a number of seconds, staying inside the video. */
  skip(delta) {
    const duration = Number.isFinite(this.video.duration) ? this.video.duration : 0;
    this.video.currentTime = Math.min(duration, Math.max(0, this.video.currentTime + delta));
  }

  /** True once the browser has enough media to start playback. */
  hasPlayableBuffer() {
    if (this.video.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) return true;
    return this.video.buffered.length > 0;
  }
}

function waitForVideoEvent(video, eventName) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error("Timed out while loading the movie."));
    }, PLAYABLE_TIMEOUT_MS);
    const onReady = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error("The movie could not be loaded."));
    };
    function cleanup() {
      clearTimeout(timer);
      video.removeEventListener(eventName, onReady);
      video.removeEventListener("error", onError);
    }
    video.addEventListener(eventName, onReady, { once: true });
    video.addEventListener("error", onError, { once: true });
  });
}

/**
 * Load a URL in a temporary video element and confirm the browser can play it.
 * Uses the same CORS mode as the main player.
 */
export async function testVideoPlayable(url) {
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  const player = new Player(video);
  try {
    const ready = waitForVideoEvent(video, "loadedmetadata");
    try {
      await player.load(url);
      if (video.readyState < HTMLMediaElement.HAVE_METADATA) await ready;
    } catch (error) {
      ready.catch(() => {});
      throw error;
    }
    if (!Number.isFinite(video.duration) || video.duration <= 0) {
      throw new Error("The movie loaded, but it has no playable duration.");
    }
    try {
      await video.play();
      video.pause();
    } catch {
      // Metadata is enough to call the movie playable if autoplay is blocked.
    }
    return {
      duration: video.duration,
      width: video.videoWidth,
      height: video.videoHeight,
    };
  } finally {
    player.destroyHls();
    video.pause();
    video.removeAttribute("src");
    video.load();
  }
}
