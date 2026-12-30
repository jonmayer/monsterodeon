/*
  Monsterodeon page controller.

  Wires the player, schedule, capture overlay, text-only posts, live feed,
  and configuration screen together. Mastodon calls live in mastodon.js.
*/

import {
  activeVideo,
  appendHashtags,
  blankMovie,
  findMovieByName,
  loadAppState,
  movieFromConfig,
  movieLabel,
  NEW_MOVIE_VALUE,
  saveAppState,
} from "./config.js";
import { LiveFeed } from "./feed.js";
import {
  fetchAccountStatuses,
  hasMastodonConfig,
  lookupAccount,
  publishStatus,
  verifyConnection,
} from "./mastodon.js";
import { formatSkew, formatTimestamp, Player, testVideoPlayable } from "./player.js";
import {
  formatMovieShare,
  htmlToPlainText,
  parseEmceeList,
  parseMovieShare,
  SHARE_HASHTAG,
} from "./share.js";

const SEEN_SHARES_KEY = "monsterodeon.seenShares";
const EMCEE_POLL_MS = 60000;

/* ------------------------------------------------------------------
   DOM references and page state
   ------------------------------------------------------------------ */

const els = {
  shell: document.querySelector("#shell"),
  playerView: document.querySelector("#player-view"),
  configView: document.querySelector("#config-view"),
  video: document.querySelector("#video"),
  videoTitle: document.querySelector("#video-title"),
  videoPane: document.querySelector("#video-pane"),
  videoError: document.querySelector("#video-error"),
  countdownOverlay: document.querySelector("#countdown-overlay"),
  countdownLabel: document.querySelector("#countdown-label"),
  countdownTime: document.querySelector("#countdown-time"),
  countdownNote: document.querySelector("#countdown-note"),
  autoplayOverlay: document.querySelector("#autoplay-overlay"),
  clickToStart: document.querySelector("#click-to-start"),
  playBtn: document.querySelector("#play-btn"),
  pauseBtn: document.querySelector("#pause-btn"),
  captureBtn: document.querySelector("#capture-btn"),
  resyncBtn: document.querySelector("#resync-btn"),
  postBtn: document.querySelector("#post-btn"),
  captureHotkey: document.querySelector("#capture-hotkey"),
  resyncHotkey: document.querySelector("#resync-hotkey"),
  timeReadout: document.querySelector("#time-readout"),
  durationReadout: document.querySelector("#duration-readout"),
  skewReadout: document.querySelector("#skew-readout"),
  scheduleInput: document.querySelector("#schedule-input"),
  armBtn: document.querySelector("#arm-btn"),
  disarmBtn: document.querySelector("#disarm-btn"),
  scheduleStatus: document.querySelector("#schedule-status"),
  configScheduleStatus: document.querySelector("#config-schedule-status"),
  fullscreenBtn: document.querySelector("#fullscreen-btn"),
  divider: document.querySelector("#divider"),
  stage: document.querySelector("#stage"),
  feedPane: document.querySelector("#feed-pane"),
  movieSelect: document.querySelector("#movie-select"),
  movieDelete: document.querySelector("#movie-delete"),
  movieConfigForm: document.querySelector("#movie-config-form"),
  userConfigForm: document.querySelector("#user-config-form"),
  movieConfigStatus: document.querySelector("#movie-config-status"),
  userConfigStatus: document.querySelector("#user-config-status"),
  movieTestConnection: document.querySelector("#movie-test-connection"),
  movieShare: document.querySelector("#movie-share"),
  userTestConnection: document.querySelector("#user-test-connection"),
  shareOverlay: document.querySelector("#share-overlay"),
  shareText: document.querySelector("#share-text"),
  shareStatus: document.querySelector("#share-status"),
  shareCopy: document.querySelector("#share-copy"),
  sharePublish: document.querySelector("#share-publish"),
  shareClose: document.querySelector("#share-close"),
  tokenHelpBtn: document.querySelector("#token-help-btn"),
  tokenHelp: document.querySelector("#token-help"),
  tokenHelpClose: document.querySelector("#token-help-close"),
  composeOverlay: document.querySelector("#compose-overlay"),
  composeTitle: document.querySelector("#compose-title"),
  composeImage: document.querySelector("#compose-image"),
  composeText: document.querySelector("#compose-text"),
  composeCount: document.querySelector("#compose-count"),
  composeVisibility: document.querySelector("#compose-visibility"),
  composeSensitive: document.querySelector("#compose-sensitive"),
  composeCw: document.querySelector("#compose-cw"),
  composeStatus: document.querySelector("#compose-status"),
  composeAbort: document.querySelector("#compose-abort"),
  composePublish: document.querySelector("#compose-publish"),
};

const loaded = loadAppState();

const state = {
  config: loaded.config,
  movies: loaded.movies,
  activeMovieId: loaded.activeMovieId,
  player: new Player(els.video),
  feed: new LiveFeed({
    listEl: document.querySelector("#feed-list"),
    statusEl: document.querySelector("#feed-status"),
    tagEl: document.querySelector("#feed-tag"),
    jumpEl: document.querySelector("#jump-latest"),
    scrollerEl: document.querySelector("#feed-list"),
  }),
  scheduleAt: null, // wall-clock movie sign, in milliseconds
  scheduleTimer: null,
  compose: null, // open screenshot or text post, if any
  maxChars: 500,
  publishing: false,
  shareIdempotencyKey: null,
  seenShareIds: new Set(),
  emceePollTimer: null,
  pollingEmcees: false,
};

/* ------------------------------------------------------------------
   Views and configuration form
   ------------------------------------------------------------------ */

function showView() {
  const configRoute = location.hash.startsWith("#/config");
  els.playerView.classList.toggle("hidden", configRoute);
  els.configView.classList.toggle("hidden", !configRoute);
  if (!configRoute && helpOpen()) closeTokenHelp();
}

function setSectionStatus(statusEl, message, kind = "") {
  statusEl.textContent = message;
  statusEl.className = `config-status ${kind}`.trim();
}

function fillConfigForm(form) {
  for (const [key, value] of Object.entries(state.config)) {
    const field = form.elements[key];
    if (!field) continue;
    if (field.type === "checkbox") field.checked = Boolean(value);
    else field.value = value ?? "";
  }
}

function fillAllConfigForms() {
  fillConfigForm(els.movieConfigForm);
  fillConfigForm(els.userConfigForm);
  renderMovieSelect();
}

function persistState() {
  saveAppState(state);
}

function renderMovieSelect() {
  const select = els.movieSelect;
  select.replaceChildren();
  for (const movie of state.movies) {
    const option = document.createElement("option");
    option.value = movie.id;
    option.textContent = movieLabel(movie);
    select.append(option);
  }
  const fresh = document.createElement("option");
  fresh.value = NEW_MOVIE_VALUE;
  fresh.textContent = "New movie...";
  select.append(fresh);
  select.value = state.activeMovieId || NEW_MOVIE_VALUE;
  els.movieDelete.disabled = !state.activeMovieId;
}

function applyMovieToForm(movie) {
  const draft = { ...state.config, ...movie };
  for (const [key, value] of Object.entries(draft)) {
    const field = els.movieConfigForm.elements[key];
    if (!field) continue;
    if (field.type === "checkbox") field.checked = Boolean(value);
    else field.value = value ?? "";
  }
}

async function activateMovie(movieId) {
  const movie = state.movies.find((item) => item.id === movieId);
  if (!movie) return;
  state.activeMovieId = movie.id;
  state.config = { ...state.config, ...movieFromConfig(movie) };
  persistState();
  applyMovieToForm(movie);
  renderMovieSelect();
  disarmSchedule();
  await initPlayer();
}

/** Read one section and keep the other section's saved values. */
function readConfigSection(form) {
  const next = { ...state.config };
  for (const key of Object.keys(next)) {
    const field = form.elements[key];
    if (!field) continue;
    if (field.type === "checkbox") next[key] = field.checked;
    else if (key === "jpegQuality") next[key] = Number(field.value || 0.85);
    else next[key] = field.value;
  }
  next.captureKey = "c";
  next.resyncKey = "r";
  return next;
}

/* ------------------------------------------------------------------
   Playback readout, schedule, and resync
   ------------------------------------------------------------------ */

/** Seconds into the video that the scheduled timeline says we should be. */
function desiredTimestamp() {
  if (!state.scheduleAt) return null;
  return (Date.now() - state.scheduleAt) / 1000;
}

function setScheduleStatus(message) {
  els.scheduleStatus.textContent = message;
  els.configScheduleStatus.textContent = message;
}

/**
 * Gray out toolbar buttons that cannot act right now.
 * The buttons stay visible and keep the same size.
 */
function updateToolbar() {
  const paused = els.video.paused;
  const time = els.video.currentTime || 0;
  const duration = Number.isFinite(els.video.duration) ? els.video.duration : 0;
  const captureKey = state.config.captureKey.toUpperCase();
  const resyncKey = state.config.resyncKey.toUpperCase();

  els.playBtn.disabled = !paused;
  els.pauseBtn.disabled = paused;
  els.captureBtn.disabled = !els.video.videoWidth;
  els.resyncBtn.disabled = !state.scheduleAt;
  els.captureHotkey.textContent = captureKey;
  els.resyncHotkey.textContent = resyncKey;
  els.captureBtn.title = `Capture screenshot (${captureKey})`;
  els.resyncBtn.title = `Resync to the scheduled timeline (${resyncKey})`;
  els.captureBtn.setAttribute("aria-label", `Capture screenshot, ${captureKey}`);
  els.resyncBtn.setAttribute("aria-label", `Resync, ${resyncKey}`);

  document.querySelectorAll("[data-skip]").forEach((button) => {
    const delta = Number(button.dataset.skip);
    const atStart = time <= 0;
    const atEnd = duration <= 0 || time >= duration;
    button.disabled = delta < 0 ? atStart : atEnd;
  });
}

function updateReadout() {
  els.timeReadout.textContent = formatTimestamp(els.video.currentTime || 0);
  els.durationReadout.textContent = formatTimestamp(els.video.duration);
  const desired = desiredTimestamp();
  if (desired == null || desired < 0) {
    els.skewReadout.textContent = "unavailable";
  } else {
    els.skewReadout.textContent = formatSkew((els.video.currentTime || 0) - desired);
  }
  updateToolbar();
}

function showVideoError(message) {
  els.videoError.textContent = message;
  els.videoError.classList.remove("hidden");
}

function hideVideoError() {
  els.videoError.classList.add("hidden");
}

async function loadCurrentVideo() {
  const video = activeVideo(state.config);
  els.videoTitle.textContent = video.name;
  hideVideoError();
  try {
    await state.player.load(video.url);
  } catch (error) {
    showVideoError(
      error.message ||
        "Could not load this video. Capture needs a CORS-enabled MP4, WebM, or HLS URL.",
    );
  }
}

async function playVideo() {
  if (!els.video.paused) return;
  try {
    await els.video.play();
  } catch {
    els.autoplayOverlay.classList.remove("hidden");
  }
}

function pauseVideo() {
  if (!els.video.paused) els.video.pause();
}

async function togglePlay() {
  if (els.video.paused) await playVideo();
  else pauseVideo();
}

function disarmSchedule() {
  state.scheduleAt = null;
  if (state.scheduleTimer) {
    clearInterval(state.scheduleTimer);
    state.scheduleTimer = null;
  }
  els.countdownOverlay.classList.add("hidden");
  els.autoplayOverlay.classList.add("hidden");
  setScheduleStatus("No schedule armed");
}

function remainingMs() {
  return state.scheduleAt - Date.now();
}

async function startScheduledPlayback() {
  els.countdownOverlay.classList.add("hidden");
  if (!state.player.hasPlayableBuffer()) {
    els.countdownNote.textContent = "Buffering is still in progress.";
  }
  try {
    await els.video.play();
    els.autoplayOverlay.classList.add("hidden");
  } catch {
    els.autoplayOverlay.classList.remove("hidden");
  }
  setScheduleStatus("Movie sign reached");
  if (state.scheduleTimer) {
    clearInterval(state.scheduleTimer);
    state.scheduleTimer = null;
  }
}

/**
 * Keep the countdown honest even if the tab was in the background.
 * The label changes to "We have movie sign!" for the final second.
 */
function tickSchedule() {
  if (!state.scheduleAt) return;
  const remain = remainingMs();
  if (remain <= 0) {
    startScheduledPlayback();
    return;
  }
  const seconds = Math.ceil(remain / 1000);
  els.countdownOverlay.classList.remove("hidden");
  els.countdownTime.textContent = formatTimestamp(remain / 1000);
  if (seconds <= 1) {
    els.countdownLabel.textContent = "We have movie sign!";
  } else {
    els.countdownLabel.textContent = "countdown to movie sign";
  }
  els.countdownNote.textContent = state.player.hasPlayableBuffer()
    ? "Movie is buffered."
    : "Buffering movie...";
}

/** Start buffering now, then begin playback when the chosen clock time arrives. */
async function armSchedule() {
  const value = els.scheduleInput.value;
  if (!value) {
    setScheduleStatus("Pick a start time first.");
    return;
  }
  state.scheduleAt = new Date(value).getTime();
  els.video.pause();
  els.video.currentTime = 0;
  await loadCurrentVideo();
  setScheduleStatus(`Armed for ${new Date(state.scheduleAt).toLocaleString()}`);
  if (state.scheduleTimer) clearInterval(state.scheduleTimer);
  state.scheduleTimer = setInterval(tickSchedule, 200);
  tickSchedule();
  // The countdown lives on the player, so leave the configuration page.
  if (location.hash.startsWith("#/config")) location.hash = "#/";
}

/** Seek to the timestamp the scheduled timeline says we should be at. */
function resync() {
  if (!state.scheduleAt) return;
  const duration = Number.isFinite(els.video.duration) ? els.video.duration : 0;
  const desired = Math.max(0, desiredTimestamp() || 0);
  els.video.currentTime = Math.min(duration, desired);
}

/* ------------------------------------------------------------------
   Capture and compose
   ------------------------------------------------------------------ */

function isTypingTarget(target) {
  return Boolean(target.closest("input, textarea, select, [contenteditable='true']"));
}

function overlayOpen() {
  return !els.composeOverlay.classList.contains("hidden");
}

function helpOpen() {
  return !els.tokenHelp.classList.contains("hidden");
}

function shareOpen() {
  return !els.shareOverlay.classList.contains("hidden");
}

state.seenShareIds = loadSeenShareIds();

function loadSeenShareIds() {
  try {
    const saved = JSON.parse(localStorage.getItem(SEEN_SHARES_KEY) || "[]");
    return new Set(Array.isArray(saved) ? saved : []);
  } catch {
    return new Set();
  }
}

function rememberShareId(id) {
  state.seenShareIds.add(id);
  localStorage.setItem(SEEN_SHARES_KEY, JSON.stringify([...state.seenShareIds].slice(-500)));
}

function openShare() {
  const draft = readConfigSection(els.movieConfigForm);
  if (!draft.videoName.trim()) {
    setSectionStatus(els.movieConfigStatus, "Enter a video name before sharing.", "err");
    return;
  }
  state.shareIdempotencyKey = crypto.randomUUID();
  els.shareText.value = formatMovieShare(draft);
  els.shareStatus.textContent = hasMastodonConfig(state.config)
    ? ""
    : "Save Mastodon server and access token before posting.";
  els.sharePublish.disabled = false;
  els.shareOverlay.classList.remove("hidden");
  els.shareCopy.focus();
}

function closeShare() {
  els.shareOverlay.classList.add("hidden");
  state.shareIdempotencyKey = null;
  els.movieShare.focus();
}

/**
 * Add a parsed share as a new movie. An existing movie with the same
 * video name is left unchanged.
 */
function importSharedMovie(movie, sourceLabel) {
  if (findMovieByName(state.movies, movie.videoName)) return false;
  state.movies.push({
    id: crypto.randomUUID(),
    ...movie,
  });
  persistState();
  renderMovieSelect();
  setSectionStatus(
    els.movieConfigStatus,
    `Imported ${movie.videoName} from ${sourceLabel}.`,
    "ok",
  );
  return true;
}

function statusHasShareTag(status) {
  const tags = status.tags || [];
  if (tags.some((tag) => String(tag.name || "").toLowerCase() === SHARE_HASHTAG)) return true;
  return htmlToPlainText(status.content).toLowerCase().includes(`#${SHARE_HASHTAG}`);
}

async function pollEmcees() {
  if (state.pollingEmcees) return;
  const emcees = parseEmceeList(state.config.emcees);
  if (!emcees.length || !hasMastodonConfig(state.config)) return;

  state.pollingEmcees = true;
  try {
    for (const acct of emcees) {
      const account = await lookupAccount(state.config, acct);
      const statuses = await fetchAccountStatuses(state.config, account.id);
      for (const status of statuses) {
        const source = status.reblog || status;
        if (state.seenShareIds.has(source.id) || !statusHasShareTag(source)) continue;
        const movie = parseMovieShare(htmlToPlainText(source.content));
        rememberShareId(source.id);
        if (!movie) continue;
        importSharedMovie(movie, `@${account.acct}`);
      }
    }
  } catch {
    // A failed poll should not interrupt playback. The next interval retries.
  } finally {
    state.pollingEmcees = false;
  }
}

function startEmceePolling() {
  if (state.emceePollTimer) clearInterval(state.emceePollTimer);
  pollEmcees();
  state.emceePollTimer = setInterval(pollEmcees, EMCEE_POLL_MS);
}

function openTokenHelp() {
  els.tokenHelp.classList.remove("hidden");
  els.tokenHelpClose.focus();
}

function closeTokenHelp() {
  els.tokenHelp.classList.add("hidden");
  els.tokenHelpBtn.focus();
}

function updateCharCount() {
  const text = appendHashtags(els.composeText.value, state.config.postHashtags);
  els.composeCount.textContent = `${text.length} / ${state.maxChars}`;
}

function closeCompose() {
  els.composeOverlay.classList.add("hidden");
  state.compose = null;
  state.publishing = false;
  els.composePublish.disabled = false;
  els.videoPane.focus();
}

function openCompose(mode, capture = null) {
  state.compose = {
    mode,
    capture,
    idempotencyKey: crypto.randomUUID(),
  };
  els.composeTitle.textContent = mode === "image" ? "Publish screenshot" : "Text-only post";
  els.composeText.value = "";
  els.composeVisibility.value = state.config.visibility;
  els.composeSensitive.checked = Boolean(state.config.sensitive);
  els.composeCw.value = state.config.contentWarning || "";
  els.composeStatus.textContent = hasMastodonConfig(state.config)
    ? ""
    : "Save Mastodon server and access token before publishing.";
  if (capture?.dataUrl) {
    els.composeImage.src = capture.dataUrl;
    els.composeImage.classList.remove("hidden");
  } else {
    els.composeImage.removeAttribute("src");
    els.composeImage.classList.add("hidden");
  }
  els.composeOverlay.classList.remove("hidden");
  updateCharCount();
  els.composeText.focus();
}

/**
 * Copy the current frame, scale it if a height is configured, and open
 * the text-plus-image composer. Playback is left running.
 */
function captureFrame() {
  if (overlayOpen()) return;
  if (!els.video.videoWidth || !els.video.videoHeight) {
    showVideoError("No video frame is available to capture yet.");
    return;
  }

  const capturedAt = new Date();
  const videoTime = els.video.currentTime || 0;
  const source = document.createElement("canvas");
  source.width = els.video.videoWidth;
  source.height = els.video.videoHeight;
  const sourceCtx = source.getContext("2d");

  try {
    sourceCtx.drawImage(els.video, 0, 0, source.width, source.height);
    // Reading a pixel throws if the video was not loaded with CORS.
    sourceCtx.getImageData(0, 0, 1, 1);
  } catch {
    showVideoError(
      "Could not capture this frame. The video must be served with CORS headers, and the page must load it in CORS mode.",
    );
    return;
  }

  const targetHeight = Number(state.config.screenshotHeight);
  const canvas = document.createElement("canvas");
  if (Number.isFinite(targetHeight) && targetHeight > 0) {
    canvas.height = Math.round(targetHeight);
    canvas.width = Math.max(1, Math.round((source.width / source.height) * canvas.height));
  } else {
    canvas.width = source.width;
    canvas.height = source.height;
  }
  canvas.getContext("2d").drawImage(source, 0, 0, canvas.width, canvas.height);

  const quality = Math.min(1, Math.max(0.1, Number(state.config.jpegQuality) || 0.85));
  canvas.toBlob(
    (blob) => {
      if (!blob) {
        showVideoError("Could not encode the screenshot as JPEG.");
        return;
      }
      hideVideoError();
      openCompose("image", {
        blob,
        dataUrl: canvas.toDataURL("image/jpeg", quality),
        videoTime,
        capturedAt,
        width: canvas.width,
        height: canvas.height,
      });
    },
    "image/jpeg",
    quality,
  );
}

function altTextFor(capture) {
  const name = activeVideo(state.config).name;
  const stamp = capture.capturedAt.toLocaleString();
  return `${name} at ${formatTimestamp(capture.videoTime)}, captured ${stamp}`;
}

async function publishCompose() {
  if (!state.compose || state.publishing) return;
  if (!hasMastodonConfig(state.config)) {
    els.composeStatus.textContent = "Save Mastodon server and access token before publishing.";
    return;
  }
  const text = appendHashtags(els.composeText.value, state.config.postHashtags);
  if (!text && state.compose.mode !== "image") {
    els.composeStatus.textContent = "Enter some text before publishing.";
    return;
  }
  if (text.length > state.maxChars) {
    els.composeStatus.textContent = `Post is ${text.length} characters; limit is ${state.maxChars}.`;
    return;
  }

  state.publishing = true;
  els.composePublish.disabled = true;
  els.composeStatus.textContent = "Publishing...";
  try {
    const status = await publishStatus(state.config, {
      text,
      blob: state.compose.capture?.blob,
      altText: state.compose.capture ? altTextFor(state.compose.capture) : "",
      visibility: els.composeVisibility.value,
      sensitive: els.composeSensitive.checked,
      spoilerText: els.composeCw.value.trim(),
      idempotencyKey: state.compose.idempotencyKey,
    });
    els.composeStatus.textContent = status.url ? `Published: ${status.url}` : "Published.";
    setTimeout(closeCompose, 700);
  } catch (error) {
    state.publishing = false;
    els.composePublish.disabled = false;
    els.composeStatus.textContent = error.message || "Publish failed.";
  }
}

/* ------------------------------------------------------------------
   Divider and keyboard
   ------------------------------------------------------------------ */

function bindDivider() {
  let dragging = false;
  els.divider.addEventListener("pointerdown", (event) => {
    dragging = true;
    els.divider.setPointerCapture(event.pointerId);
  });
  els.divider.addEventListener("pointermove", (event) => {
    if (!dragging) return;
    const rect = els.stage.getBoundingClientRect();
    const minVideo = 280;
    const minFeed = 240;
    const feedWidth = Math.min(
      rect.width - minVideo - 8,
      Math.max(minFeed, rect.right - event.clientX),
    );
    els.feedPane.style.flex = `0 0 ${feedWidth}px`;
    els.videoPane.style.flex = "1 1 auto";
  });
  const stop = () => {
    dragging = false;
  };
  els.divider.addEventListener("pointerup", stop);
  els.divider.addEventListener("pointercancel", stop);
}

function bindHotkeys() {
  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && helpOpen()) {
      event.preventDefault();
      closeTokenHelp();
      return;
    }
    if (event.key === "Escape" && shareOpen()) {
      event.preventDefault();
      closeShare();
      return;
    }
    if (helpOpen() || shareOpen()) return;
    if (isTypingTarget(event.target)) {
      if (event.key === "Escape" && overlayOpen()) {
        event.preventDefault();
        closeCompose();
      }
      return;
    }
    const key = event.key.toLowerCase();
    if (key === state.config.captureKey) {
      event.preventDefault();
      captureFrame();
    } else if (key === state.config.resyncKey) {
      event.preventDefault();
      resync();
    } else if (key === "p") {
      event.preventDefault();
      if (!overlayOpen()) openCompose("text");
    } else if (event.key === " ") {
      event.preventDefault();
      togglePlay();
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      state.player.skip(event.shiftKey ? -60 : -5);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      state.player.skip(event.shiftKey ? 60 : 5);
    } else if (event.key === ",") {
      event.preventDefault();
      state.player.skip(-1);
    } else if (event.key === ".") {
      event.preventDefault();
      state.player.skip(1);
    } else if (event.key === "[") {
      event.preventDefault();
      state.player.skip(-300);
    } else if (event.key === "]") {
      event.preventDefault();
      state.player.skip(300);
    } else if (event.key === "Escape") {
      if (overlayOpen()) closeCompose();
      else if (document.fullscreenElement) document.exitFullscreen();
    }
  });
}

/* ------------------------------------------------------------------
   Startup
   ------------------------------------------------------------------ */

async function refreshInstanceLimits() {
  if (!state.config.mastodonServer.trim()) return;
  try {
    const { instance } = await verifyConnection(state.config);
    state.maxChars = instance.configuration?.statuses?.maxCharacters || 500;
  } catch {
    state.maxChars = 500;
  }
}

async function initPlayer() {
  await loadCurrentVideo();
  await state.feed.start(state.config);
  await refreshInstanceLimits();
}

els.playBtn.addEventListener("click", playVideo);
els.pauseBtn.addEventListener("click", pauseVideo);
els.captureBtn.addEventListener("click", captureFrame);
els.resyncBtn.addEventListener("click", resync);
els.postBtn.addEventListener("click", () => {
  if (!overlayOpen()) openCompose("text");
});
els.armBtn.addEventListener("click", armSchedule);
els.disarmBtn.addEventListener("click", disarmSchedule);
els.clickToStart.addEventListener("click", async () => {
  els.autoplayOverlay.classList.add("hidden");
  await els.video.play();
});
els.fullscreenBtn.addEventListener("click", async () => {
  if (document.fullscreenElement) await document.exitFullscreen();
  else await els.shell.requestFullscreen();
});
document.querySelectorAll("[data-skip]").forEach((button) => {
  button.addEventListener("click", () => state.player.skip(Number(button.dataset.skip)));
});
els.tokenHelpBtn.addEventListener("click", openTokenHelp);
els.tokenHelpClose.addEventListener("click", closeTokenHelp);
els.tokenHelp.addEventListener("click", (event) => {
  if (event.target === els.tokenHelp) closeTokenHelp();
});
els.composeAbort.addEventListener("click", closeCompose);
els.composePublish.addEventListener("click", publishCompose);
els.composeText.addEventListener("input", updateCharCount);
els.video.addEventListener("timeupdate", updateReadout);
els.video.addEventListener("loadedmetadata", updateReadout);
els.video.addEventListener("play", updateReadout);
els.video.addEventListener("pause", updateReadout);
els.video.addEventListener("seeked", updateReadout);
els.video.addEventListener("ended", updateReadout);
els.video.addEventListener("error", () => {
  showVideoError(
    "Could not load this video. Capture needs a CORS-enabled MP4, WebM, or HLS URL.",
  );
});
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) tickSchedule();
});

els.movieSelect.addEventListener("change", async () => {
  const movieId = els.movieSelect.value;
  if (!movieId) {
    state.activeMovieId = null;
    applyMovieToForm(blankMovie());
    renderMovieSelect();
    setSectionStatus(els.movieConfigStatus, "New movie. Save to add it.");
    return;
  }
  await activateMovie(movieId);
  setSectionStatus(els.movieConfigStatus, `Restored ${movieLabel(state.movies.find((movie) => movie.id === movieId))}.`, "ok");
});

els.movieDelete.addEventListener("click", async () => {
  if (!state.activeMovieId) return;
  const removed = state.movies.find((movie) => movie.id === state.activeMovieId);
  state.movies = state.movies.filter((movie) => movie.id !== state.activeMovieId);
  const next = state.movies[0];
  if (next) {
    await activateMovie(next.id);
  } else {
    state.activeMovieId = null;
    state.config = { ...state.config, ...blankMovie() };
    persistState();
    applyMovieToForm(blankMovie());
    renderMovieSelect();
    disarmSchedule();
    await initPlayer();
  }
  setSectionStatus(
    els.movieConfigStatus,
    removed ? `Deleted ${movieLabel(removed)}.` : "Deleted.",
    "ok",
  );
});

els.movieConfigForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const draft = readConfigSection(els.movieConfigForm);
  const name = draft.videoName.trim();
  if (!name) {
    setSectionStatus(els.movieConfigStatus, "Enter a video name before saving.", "err");
    return;
  }
  if (findMovieByName(state.movies, name, state.activeMovieId)) {
    setSectionStatus(els.movieConfigStatus, `A movie named ${name} already exists.`, "err");
    return;
  }

  const movie = {
    id: state.activeMovieId || crypto.randomUUID(),
    ...movieFromConfig(draft),
    videoName: name,
  };
  const index = state.movies.findIndex((item) => item.id === movie.id);
  if (index >= 0) state.movies[index] = movie;
  else state.movies.push(movie);

  state.activeMovieId = movie.id;
  state.config = { ...draft, ...movieFromConfig(movie) };
  persistState();
  setSectionStatus(els.movieConfigStatus, "Saved.", "ok");
  fillConfigForm(els.movieConfigForm);
  renderMovieSelect();
  await initPlayer();
});

els.userConfigForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  state.config = readConfigSection(els.userConfigForm);
  persistState();
  setSectionStatus(els.userConfigStatus, "Saved.", "ok");
  fillConfigForm(els.userConfigForm);
  await initPlayer();
  startEmceePolling();
});

els.movieShare.addEventListener("click", openShare);
els.shareClose.addEventListener("click", closeShare);
els.shareOverlay.addEventListener("click", (event) => {
  if (event.target === els.shareOverlay) closeShare();
});
els.shareCopy.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(els.shareText.value);
    els.shareStatus.textContent = "Copied.";
  } catch {
    els.shareText.select();
    els.shareStatus.textContent = "Copy failed. Select the text and copy it manually.";
  }
});
els.sharePublish.addEventListener("click", async () => {
  if (!hasMastodonConfig(state.config)) {
    els.shareStatus.textContent = "Save Mastodon server and access token before posting.";
    return;
  }
  const text = els.shareText.value.trim();
  if (text.length > state.maxChars) {
    els.shareStatus.textContent = `Share is ${text.length} characters; limit is ${state.maxChars}.`;
    return;
  }
  els.sharePublish.disabled = true;
  els.shareStatus.textContent = "Posting...";
  try {
    const status = await publishStatus(state.config, {
      text,
      visibility: readConfigSection(els.movieConfigForm).visibility,
      sensitive: false,
      spoilerText: "",
      idempotencyKey: state.shareIdempotencyKey,
    });
    els.shareStatus.textContent = status.url ? `Posted: ${status.url}` : "Posted.";
  } catch (error) {
    els.sharePublish.disabled = false;
    els.shareStatus.textContent = error.message || "Post failed.";
  }
});

els.movieTestConnection.addEventListener("click", async () => {
  const draft = readConfigSection(els.movieConfigForm);
  const video = activeVideo(draft);
  setSectionStatus(els.movieConfigStatus, "Checking movie...");
  try {
    const result = await testVideoPlayable(video.url);
    const size = result.width && result.height ? ` ${result.width}x${result.height}` : "";
    setSectionStatus(
      els.movieConfigStatus,
      `Movie is playable${size}, duration ${formatTimestamp(result.duration)}.`,
      "ok",
    );
  } catch (error) {
    setSectionStatus(els.movieConfigStatus, error.message || "Movie is not playable.", "err");
  }
});

els.userTestConnection.addEventListener("click", async () => {
  const draft = readConfigSection(els.userConfigForm);
  try {
    const { account } = await verifyConnection(draft);
    setSectionStatus(els.userConfigStatus, `Connected as @${account.acct}`, "ok");
  } catch (error) {
    setSectionStatus(els.userConfigStatus, error.message || "Connection failed.", "err");
  }
});

window.addEventListener("hashchange", showView);
bindDivider();
bindHotkeys();
fillAllConfigForms();
showView();
els.videoPane.tabIndex = -1;
initPlayer();
startEmceePolling();
setInterval(updateReadout, 250);
