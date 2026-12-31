/*
  Monsterodeon page controller.

  Wires the player, schedule, capture overlay, text-only posts, live feed,
  and configuration screen together. Mastodon calls live in mastodon.js.
*/

import {
  activeVideo,
  appendHashtags,
  blankMovie,
  exampleMovie,
  addImportedMovie,
  findMovieByName,
  clearAppState,
  DEFAULT_CONFIG,
  loadAppState,
  movieHasNameAndUrl,
  shouldImportSharedMovie,
  movieFromConfig,
  movieLabel,
  NEW_MOVIE_VALUE,
  sanitizeFollowedHashtag,
  sanitizePostHashtags,
  saveAppState,
  screenshotOutputSize,
} from "./config.js";
import { LiveFeed } from "./feed.js";
import {
  compareStatusIds,
  EMCEE_POLL_MAX_POSTS,
  EMCEE_POLL_PAGE_SIZE,
  hasImportedShare,
  normalizeEmceeKey,
  remainingHistoryPosts,
  remainingPollPosts,
  rememberImportedShare,
  removePendingShare,
  updateEmceeCursor,
  upsertPendingShare,
} from "./emcee-poll.js";
import {
  fetchAccountStatuses,
  hasMastodonConfig,
  lookupAccount,
  publishStatus,
  verifyConnection,
} from "./mastodon.js";
import { inspectInstance, tokenGuide } from "./instance.js";
import {
  estimateJpegBytes,
  formatJpegShotSize,
  qualityKey,
} from "./jpeg-estimate.js";
import { formatSkew, formatTimestamp, Player, testVideoPlayable } from "./player.js";
import {
  formatImportDetails,
  formatMovieShare,
  formatMovieShareWarning,
  formatShareSourceLabel,
  htmlToPlainText,
  parseEmceeList,
  importedMovieHostIsPublic,
  parseImportedShareText,
  parseMovieShare,
  SHARE_HASHTAG,
  truncateSharePost,
} from "./share.js";
import {
  defaultTimeZone,
  formatClockTime,
  formatZoneOffset,
  formatZonedStart,
  listTimeZones,
  localTimeZone,
  parseClockTime,
  parseStartAt,
  zonedWallTimeToUtcMs,
} from "./time.js";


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
  playIcon: document.querySelector("#play-icon"),
  captureBtn: document.querySelector("#capture-btn"),
  resyncBtn: document.querySelector("#resync-btn"),
  postBtn: document.querySelector("#post-btn"),
  captureHotkey: document.querySelector("#capture-hotkey"),
  resyncHotkey: document.querySelector("#resync-hotkey"),
  timeReadout: document.querySelector("#time-readout"),
  durationReadout: document.querySelector("#duration-readout"),
  skewReadout: document.querySelector("#skew-readout"),
  scheduleDate: document.querySelector("#schedule-date"),
  scheduleTime: document.querySelector("#schedule-time"),
  scheduleZone: document.querySelector("#schedule-zone"),
  scheduleZoneNote: document.querySelector("#schedule-zone-note"),
  scheduleBtn: document.querySelector("#schedule-btn"),
  scheduleStatus: document.querySelector("#schedule-status"),
  configScheduleStatus: document.querySelector("#config-schedule-status"),
  fullscreenBtn: document.querySelector("#fullscreen-btn"),
  divider: document.querySelector("#divider"),
  stage: document.querySelector("#stage"),
  feedPane: document.querySelector("#feed-pane"),
  movieSelect: document.querySelector("#movie-select"),
  movieDelete: document.querySelector("#movie-delete"),
  movieDeleteAll: document.querySelector("#movie-delete-all"),
  deleteAllOverlay: document.querySelector("#delete-all-overlay"),
  deleteAllConfirm: document.querySelector("#delete-all-confirm"),
  deleteAllCancel: document.querySelector("#delete-all-cancel"),
  movieConfigForm: document.querySelector("#movie-config-form"),
  userConfigForm: document.querySelector("#user-config-form"),
  movieConfigStatus: document.querySelector("#movie-config-status"),
  userConfigStatus: document.querySelector("#user-config-status"),
  jpegQualityValue: document.querySelector("#jpeg-quality-value"),
  movieTestConnection: document.querySelector("#movie-test-connection"),
  movieShare: document.querySelector("#movie-share"),
  movieImport: document.querySelector("#movie-import"),
  importOverlay: document.querySelector("#import-overlay"),
  importText: document.querySelector("#import-text"),
  importDetails: document.querySelector("#import-details"),
  importStatus: document.querySelector("#import-status"),
  importConfirm: document.querySelector("#import-confirm"),
  importClose: document.querySelector("#import-close"),
  userTestConnection: document.querySelector("#user-test-connection"),
  pollEmceesBtn: document.querySelector("#poll-emcees"),
  emceeOverlay: document.querySelector("#emcee-overlay"),
  emceePollStatus: document.querySelector("#emcee-poll-status"),
  emceeResults: document.querySelector("#emcee-results"),
  emceeImport: document.querySelector("#emcee-import"),
  emceeClose: document.querySelector("#emcee-close"),
  shareOverlay: document.querySelector("#share-overlay"),
  shareWarning: document.querySelector("#share-warning"),
  shareText: document.querySelector("#share-text"),
  shareCount: document.querySelector("#share-count"),
  shareStatus: document.querySelector("#share-status"),
  shareCopy: document.querySelector("#share-copy"),
  sharePublish: document.querySelector("#share-publish"),
  shareClose: document.querySelector("#share-close"),
  tokenHelpBtn: document.querySelector("#token-help-btn"),
  tokenHelp: document.querySelector("#token-help"),
  tokenHelpClose: document.querySelector("#token-help-close"),
  setupOverlay: document.querySelector("#setup-overlay"),
  setupCard: document.querySelector("#setup-overlay .help-card"),
  setupWelcome: document.querySelector("#setup-welcome"),
  setupInstance: document.querySelector("#setup-instance"),
  setupTokenStep: document.querySelector("#setup-token-step"),
  setupEmcees: document.querySelector("#setup-emcees"),
  setupSkip: document.querySelector("#setup-skip"),
  setupStart: document.querySelector("#setup-start"),
  setupInstanceForm: document.querySelector("#setup-instance-form"),
  setupServer: document.querySelector("#setup-server"),
  setupInstanceStatus: document.querySelector("#setup-instance-status"),
  setupInstanceNext: document.querySelector("#setup-instance-next"),
  setupSoftware: document.querySelector("#setup-software"),
  setupTokenIntro: document.querySelector("#setup-token-intro"),
  setupTokenSteps: document.querySelector("#setup-token-steps"),
  setupTokenLink: document.querySelector("#setup-token-link"),
  setupTokenForm: document.querySelector("#setup-token-form"),
  setupToken: document.querySelector("#setup-token"),
  setupTokenStatus: document.querySelector("#setup-token-status"),
  setupTokenBack: document.querySelector("#setup-token-back"),
  setupTokenNext: document.querySelector("#setup-token-next"),
  setupEmceesForm: document.querySelector("#setup-emcees-form"),
  setupEmceesText: document.querySelector("#setup-emcees-text"),
  setupEmceesBack: document.querySelector("#setup-emcees-back"),
  setupEmceesNext: document.querySelector("#setup-emcees-next"),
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

/** Clear saved settings and reload as a first visit at #/. */
function resetToNewUser() {
  clearAppState();
  history.replaceState(null, "", `${location.pathname}${location.search}#/`);
  location.reload();
}

const resetting = location.hash === "#/reset";
if (resetting) resetToNewUser();

const loaded = resetting
  ? {
    config: { ...DEFAULT_CONFIG },
    movies: [],
    activeMovieId: null,
    armedMovieIds: [],
    emceePoll: null,
    tagsSanitized: false,
    seededExample: false,
    setupComplete: true,
  }
  : loadAppState();
// Keep stored movies legal after dropping characters that tags cannot contain.
// The first visit also stores the Big Buck Bunny example movie.
if (!resetting && (loaded.tagsSanitized || loaded.seededExample)) saveAppState(loaded);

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
    reconnectEl: document.querySelector("#feed-reconnect"),
    scrollerEl: document.querySelector("#feed-list"),
  }),
  scheduleAt: null, // wall-clock movie sign, in milliseconds
  scheduleTimer: null,
  armedMovieIds: new Set(loaded.armedMovieIds || []), // movies whose schedule stays armed while another movie is selected
  emceePoll: loaded.emceePoll,
  compose: null, // open screenshot or text post, if any
  maxChars: 500,
  publishing: false,
  shareIdempotencyKey: null,
  pollingEmcees: false,
  emceeCandidates: [],
  setupComplete: loaded.setupComplete !== false,
  setupChecking: false,
  setupInstance: null,
};

/* ------------------------------------------------------------------
   Views and configuration form
   ------------------------------------------------------------------ */

function showView() {
  const configRoute = location.hash.startsWith("#/config");
  els.playerView.classList.toggle("hidden", configRoute);
  els.configView.classList.toggle("hidden", !configRoute);
  if (!configRoute && helpOpen()) closeTokenHelp();
  if (!configRoute && deleteAllOpen()) closeDeleteAll();
  if (!configRoute && importOpen()) closeImport();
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
  if (form.elements.jpegQuality) updateJpegQualityLabel();
  if (form === els.movieConfigForm) fillScheduleFields(state.config);
}

function currentScreenshotSize() {
  return els.userConfigForm.elements.screenshotSize?.value || "regular";
}

function currentJpegQuality() {
  const field = els.userConfigForm.elements.jpegQuality;
  return qualityKey(field?.value || 0.85);
}

/** Show the slider quality and the approximate JPEG size beside the label. */
function updateJpegQualityLabel() {
  const quality = currentJpegQuality();
  const bytes = estimateJpegBytes(currentScreenshotSize(), quality);
  els.jpegQualityValue.textContent = `${quality} (${formatJpegShotSize(bytes)})`;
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
  fillScheduleFields(draft);
}

async function activateMovie(movieId) {
  const movie = state.movies.find((item) => item.id === movieId);
  if (!movie) return;
  state.activeMovieId = movie.id;
  state.config = { ...state.config, ...movieFromConfig(movie) };
  persistState();
  applyMovieToForm(movie);
  renderMovieSelect();
  stopLiveSchedule();
  await initPlayer();
  await restoreArmedSchedule();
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
  if (form === els.movieConfigForm) {
    Object.assign(next, readScheduleFields());
    next.postHashtags = sanitizePostHashtags(next.postHashtags);
    next.followedHashtag = sanitizeFollowedHashtag(next.followedHashtag);
  }
  return next;
}

/** Rewrite a finished tags box so only legal tag characters remain. */
function sanitizeTagField(field) {
  if (field === els.movieConfigForm.elements.postHashtags) {
    field.value = sanitizePostHashtags(field.value);
  } else if (field === els.movieConfigForm.elements.followedHashtag) {
    field.value = sanitizeFollowedHashtag(field.value);
  }
}

/** Fill the time-zone list once, with this browser's zone first. */
function fillTimeZoneSelect() {
  els.scheduleZone.replaceChildren();
  const local = localTimeZone();
  for (const zone of listTimeZones()) {
    const option = document.createElement("option");
    option.value = zone;
    option.textContent = zone === local ? `${zone} (local)` : zone;
    els.scheduleZone.append(option);
  }
  els.scheduleZone.value = local;
}

/**
 * Show a saved start instant in the split date and time fields.
 * An imported movie is converted to this browser's zone before it is saved.
 */
function fillScheduleFields(config) {
  els.scheduleZone.value = defaultTimeZone(config.timeZone);

  const startMs = parseStartAt(config.startAt);
  if (startMs === null) {
    els.scheduleDate.value = "";
    els.scheduleTime.value = "";
    updateScheduleTimeValidity();
    updateScheduleZoneNote();
    return;
  }

  const parts = formatZonedStart(startMs, els.scheduleZone.value);
  els.scheduleDate.value = parts.date;
  els.scheduleTime.value = formatClockTime(Number(parts.hour), Number(parts.minute));
  updateScheduleTimeValidity();
  updateScheduleZoneNote();
}

/** Rewrite a finished time entry to the canonical form, such as "9:00 pm". */
function canonicalizeScheduleTime() {
  const clock = parseClockTime(els.scheduleTime.value);
  if (!clock) return;
  els.scheduleTime.value = formatClockTime(clock.hour, clock.minute);
}

/** Show an unparseable time in the danger color. An empty field stays neutral. */
function updateScheduleTimeValidity() {
  const value = els.scheduleTime.value.trim();
  const invalid = Boolean(value) && !parseClockTime(value);
  els.scheduleTime.classList.toggle("invalid-time", invalid);
  els.scheduleTime.setAttribute("aria-invalid", invalid ? "true" : "false");
}

/** Read the split start-time controls as an absolute instant and zone. */
function readScheduleFields() {
  const timeZone = defaultTimeZone(els.scheduleZone.value);
  const date = els.scheduleDate.value;
  if (!date) return { startAt: "", timeZone };

  const clock = parseClockTime(els.scheduleTime.value);
  if (!clock) return { startAt: "", timeZone };

  const [year, month, day] = date.split("-").map(Number);
  const startMs = zonedWallTimeToUtcMs({
    year,
    month,
    day,
    hour: clock.hour,
    minute: clock.minute,
    second: 0,
  }, timeZone);
  return {
    startAt: startMs === null ? "" : new Date(startMs).toISOString(),
    timeZone,
  };
}

/** Show the zone offset, and the local clock time when the zone is not local. */
function updateScheduleZoneNote() {
  const schedule = readScheduleFields();
  const startMs = parseStartAt(schedule.startAt);
  if (startMs === null) {
    els.scheduleZoneNote.textContent = "";
    return;
  }

  const offset = formatZoneOffset(startMs, schedule.timeZone);
  const localZone = localTimeZone();
  if (schedule.timeZone === localZone) {
    els.scheduleZoneNote.textContent = offset;
    return;
  }

  const local = formatZonedStart(startMs, localZone);
  els.scheduleZoneNote.textContent =
    `${offset}. Your local time: ${local.date} ${local.time} ${localZone}`;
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

  els.playIcon.textContent = paused ? "▶" : "❚❚";
  els.playBtn.title = paused ? "Play (Space)" : "Pause (Space)";
  els.playBtn.setAttribute("aria-label", paused ? "Play, Space" : "Pause, Space");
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

/** Autoplay blocks need a click. Other play failures are load errors. */
function showPlayFailure(error) {
  if (error?.name === "NotAllowedError") {
    els.autoplayOverlay.classList.remove("hidden");
    return;
  }
  if (error?.name === "AbortError") return;
  showVideoError(
    "Could not load this video. Capture needs a CORS-enabled MP4, WebM, or HLS URL.",
  );
}

async function playVideo() {
  if (!els.video.paused) return;
  try {
    await els.video.play();
  } catch (error) {
    showPlayFailure(error);
  }
}

function pauseVideo() {
  if (!els.video.paused) els.video.pause();
}

async function togglePlay() {
  if (els.video.paused) await playVideo();
  else pauseVideo();
}

/** Stop the live countdown without forgetting that this movie was armed. */
function stopLiveSchedule() {
  state.scheduleAt = null;
  if (state.scheduleTimer) {
    clearInterval(state.scheduleTimer);
    state.scheduleTimer = null;
  }
  els.countdownOverlay.classList.add("hidden");
  els.autoplayOverlay.classList.add("hidden");
  setScheduleStatus("No schedule armed");
  updateScheduleButton();
}

function disarmSchedule() {
  if (state.activeMovieId) state.armedMovieIds.delete(state.activeMovieId);
  persistState();
  stopLiveSchedule();
}

function waitForVideoMetadata() {
  if (els.video.readyState >= HTMLMediaElement.HAVE_METADATA || els.video.error) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      els.video.removeEventListener("loadedmetadata", done);
      els.video.removeEventListener("error", done);
      resolve();
    };
    const timer = setTimeout(done, 15000);
    els.video.addEventListener("loadedmetadata", done, { once: true });
    els.video.addEventListener("error", done, { once: true });
  });
}

/**
 * Put a previously armed movie back into the armed state after it is
 * selected again. A start time that has already passed resumes on the
 * scheduled timeline.
 */
async function restoreArmedSchedule() {
  if (!state.activeMovieId || !state.armedMovieIds.has(state.activeMovieId)) return;
  const startMs = parseStartAt(state.config.startAt);
  if (startMs === null) {
    state.armedMovieIds.delete(state.activeMovieId);
    persistState();
    return;
  }
  if (startMs > Date.now()) {
    await armSchedule();
    return;
  }

  state.scheduleAt = startMs;
  const timeZone = defaultTimeZone(state.config.timeZone);
  const shown = formatZonedStart(startMs, timeZone);
  setScheduleStatus(`Armed for ${shown.date} ${shown.time} ${timeZone}`);
  if (state.scheduleTimer) clearInterval(state.scheduleTimer);
  state.scheduleTimer = setInterval(tickSchedule, 200);
  updateScheduleButton();
  await waitForVideoMetadata();
  resync();
  tickSchedule();
}

/** One button arms a disarmed movie and disarms an armed movie. */
function updateScheduleButton() {
  const armed = Boolean(state.scheduleAt);
  els.scheduleBtn.textContent = armed ? "Disarm schedule" : "Arm schedule";
}

async function toggleSchedule() {
  if (state.scheduleAt) disarmSchedule();
  else await armSchedule();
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
  } catch (error) {
    showPlayFailure(error);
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
  const schedule = readScheduleFields();
  const startMs = parseStartAt(schedule.startAt);
  if (startMs === null) {
    setScheduleStatus("Pick a start date and time first.");
    return;
  }
  state.scheduleAt = startMs;
  if (state.activeMovieId) {
    state.armedMovieIds.add(state.activeMovieId);
    const movie = state.movies.find((item) => item.id === state.activeMovieId);
    if (movie) {
      movie.startAt = schedule.startAt;
      movie.timeZone = schedule.timeZone;
    }
    state.config.startAt = schedule.startAt;
    state.config.timeZone = schedule.timeZone;
  }
  persistState();
  els.video.pause();
  els.video.currentTime = 0;
  await loadCurrentVideo();
  const shown = formatZonedStart(state.scheduleAt, schedule.timeZone);
  setScheduleStatus(`Armed for ${shown.date} ${shown.time} ${schedule.timeZone}`);
  if (state.scheduleTimer) clearInterval(state.scheduleTimer);
  state.scheduleTimer = setInterval(tickSchedule, 200);
  tickSchedule();
  updateScheduleButton();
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

function importOpen() {
  return !els.importOverlay.classList.contains("hidden");
}

function emceeOpen() {
  return !els.emceeOverlay.classList.contains("hidden");
}

function deleteAllOpen() {
  return !els.deleteAllOverlay.classList.contains("hidden");
}

function setupOpen() {
  return !els.setupOverlay.classList.contains("hidden");
}

function showSetupStep(step) {
  els.setupWelcome.classList.toggle("hidden", step !== "welcome");
  els.setupInstance.classList.toggle("hidden", step !== "instance");
  els.setupTokenStep.classList.toggle("hidden", step !== "token");
  els.setupEmcees.classList.toggle("hidden", step !== "emcees");
  const titleId = step === "instance"
    ? "setup-instance-title"
    : step === "token"
      ? "setup-token-title"
      : step === "emcees"
        ? "setup-emcees-title"
        : "setup-title";
  els.setupCard.setAttribute("aria-labelledby", titleId);
  if (step === "welcome") els.setupSkip.focus();
  else if (step === "instance") els.setupServer.focus();
  else if (step === "token") els.setupToken.focus();
  else els.setupEmceesText.focus();
}

function openSetup() {
  els.setupServer.value = state.config.mastodonServer || "";
  els.setupToken.value = state.config.accessToken || "";
  els.setupEmceesText.value = state.config.emcees || "";
  state.setupInstance = null;
  setSectionStatus(els.setupInstanceStatus, "");
  setSectionStatus(els.setupTokenStatus, "");
  els.setupOverlay.classList.remove("hidden");
  showSetupStep("welcome");
}

function closeSetup() {
  els.setupOverlay.classList.add("hidden");
}

function finishSetup() {
  state.setupComplete = true;
  persistState();
  closeSetup();
}

async function skipSetup() {
  state.setupComplete = true;
  persistState();
  closeSetup();
  if (location.hash !== "#/config") location.hash = "#/config";
  else showView();
}

function startSetupWizard() {
  showSetupStep("instance");
}

function renderSetupTokenStep(info) {
  const guide = tokenGuide(info.software, info.origin);
  const version = info.version ? ` ${info.version}` : "";
  els.setupSoftware.textContent = `This instance is running ${info.softwareName}${version}.`;
  els.setupTokenIntro.textContent = guide.intro;
  els.setupTokenSteps.replaceChildren();
  for (const step of guide.steps) {
    const item = document.createElement("li");
    item.textContent = step;
    els.setupTokenSteps.append(item);
  }
  els.setupTokenLink.href = guide.href;
  els.setupTokenLink.textContent = guide.linkLabel;
}

/** Check that the instance is reachable. Stay here if it is not. */
async function advanceSetupInstance(event) {
  event.preventDefault();
  if (state.setupChecking) return;
  state.setupChecking = true;
  els.setupInstanceNext.disabled = true;
  setSectionStatus(els.setupInstanceStatus, "Checking the Mastodon instance...");
  try {
    const info = await inspectInstance(els.setupServer.value);
    if (state.config.mastodonServer && state.config.mastodonServer !== info.origin) {
      els.setupToken.value = "";
    }
    els.setupServer.value = info.origin;
    els.userConfigForm.elements.mastodonServer.value = info.origin;
    state.config = readConfigSection(els.userConfigForm);
    persistState();
    state.setupInstance = info;
    renderSetupTokenStep(info);
    setSectionStatus(els.setupInstanceStatus, "");
    setSectionStatus(els.setupTokenStatus, "");
    showSetupStep("token");
  } catch (error) {
    setSectionStatus(
      els.setupInstanceStatus,
      error.message || "That Mastodon instance could not be reached.",
      "err",
    );
  } finally {
    state.setupChecking = false;
    els.setupInstanceNext.disabled = false;
  }
}

function backToSetupInstance() {
  showSetupStep("instance");
}

/** Test the wizard token. Stay on this step if the instance rejects it. */
async function advanceSetupToken(event) {
  event.preventDefault();
  if (state.setupChecking) return;
  const mastodonServer = state.setupInstance?.origin || els.setupServer.value.trim();
  const accessToken = els.setupToken.value.trim();
  if (!accessToken) {
    setSectionStatus(els.setupTokenStatus, "Enter an access token.", "err");
    return;
  }
  state.setupChecking = true;
  els.setupTokenNext.disabled = true;
  setSectionStatus(els.setupTokenStatus, "Checking the access token...");
  try {
    const { account } = await verifyConnection({ mastodonServer, accessToken });
    els.userConfigForm.elements.mastodonServer.value = mastodonServer;
    els.userConfigForm.elements.accessToken.value = accessToken;
    state.config = readConfigSection(els.userConfigForm);
    persistState();
    setSectionStatus(els.setupTokenStatus, `Connected as @${account.acct}`, "ok");
    await state.feed.start(state.config);
    await refreshInstanceLimits();
    showSetupStep("emcees");
  } catch (error) {
    setSectionStatus(els.setupTokenStatus, error.message || "Connection failed.", "err");
  } finally {
    state.setupChecking = false;
    els.setupTokenNext.disabled = false;
  }
}

function backToSetupToken() {
  showSetupStep("token");
}

async function finishSetupWizard(event) {
  event.preventDefault();
  els.userConfigForm.elements.emcees.value = els.setupEmceesText.value;
  state.config = readConfigSection(els.userConfigForm);
  finishSetup();
  await initPlayer();
}

function openDeleteAll() {
  els.deleteAllOverlay.classList.remove("hidden");
  els.deleteAllCancel.focus();
}

function closeDeleteAll() {
  els.deleteAllOverlay.classList.add("hidden");
  els.movieDeleteAll.focus();
}

/** Remove every saved movie, restore the example, and select New movie. */
async function deleteAllMovies() {
  closeDeleteAll();
  state.armedMovieIds.clear();
  state.movies = [exampleMovie()];
  state.activeMovieId = null;
  state.config = { ...state.config, ...blankMovie() };
  persistState();
  applyMovieToForm(blankMovie());
  renderMovieSelect();
  stopLiveSchedule();
  setSectionStatus(els.movieConfigStatus, "Deleted all movie configurations.", "ok");
  await initPlayer();
}

function missingMovieFieldsMessage(draft, action) {
  const missingName = !String(draft.videoName || "").trim();
  const missingUrl = !String(draft.videoUrl || "").trim();
  if (missingName && missingUrl) return `Enter a video name and a video URL before ${action}.`;
  if (missingName) return `Enter a video name before ${action}.`;
  if (missingUrl) return `Enter a video URL before ${action}.`;
  return "";
}

function shareBodyReady(text) {
  const movie = parseMovieShare(text);
  return Boolean(movie && movieHasNameAndUrl(movie));
}

function openShare() {
  const draft = readConfigSection(els.movieConfigForm);
  const missing = missingMovieFieldsMessage(draft, "sharing");
  if (missing) {
    setSectionStatus(els.movieConfigStatus, missing, "err");
    return;
  }
  state.shareIdempotencyKey = crypto.randomUUID();
  els.shareWarning.value = formatMovieShareWarning(draft);
  els.shareText.value = formatMovieShare(draft);
  updateShareCount();
  els.shareStatus.textContent = hasMastodonConfig(state.config)
    ? ""
    : "Save Mastodon server and access token before posting.";
  els.sharePublish.disabled = false;
  els.shareOverlay.classList.remove("hidden");
  els.shareWarning.focus();
}

function sharePostLength() {
  return els.shareWarning.value.length + els.shareText.value.length;
}

function updateShareCount() {
  els.shareCount.textContent = `${sharePostLength()} / ${state.maxChars}`;
}

function shareCopyText() {
  const warning = els.shareWarning.value.trim();
  const body = els.shareText.value.trim();
  return warning ? `${warning}\n\n${body}` : body;
}

function closeShare() {
  els.shareOverlay.classList.add("hidden");
  state.shareIdempotencyKey = null;
  els.movieShare.focus();
}

function openImport() {
  els.importText.value = "";
  els.importDetails.textContent = "";
  els.importStatus.textContent = "";
  els.importConfirm.disabled = false;
  els.importOverlay.classList.remove("hidden");
  els.importText.focus();
}

function closeImport() {
  els.importOverlay.classList.add("hidden");
  els.movieImport.focus();
}

/**
 * Sanitize and parse pasted share text the same way Poll Emcees does,
 * then save it when the video name is new.
 */
async function importPastedMovie() {
  const movie = parseImportedShareText(els.importText.value);
  els.importDetails.textContent = "";
  if (!movie) {
    els.importStatus.textContent = "That text is not a movie configuration.";
    return;
  }
  if (!movieHasNameAndUrl(movie)) {
    els.importStatus.textContent = "The share needs a video name and a video URL.";
    return;
  }
  els.importDetails.textContent = formatImportDetails(movie).join("\n");
  els.importStatus.textContent = "Checking the video host...";
  els.importConfirm.disabled = true;
  try {
    if (!(await importedMovieHostIsPublic(movie))) {
      els.importStatus.textContent = "The video hostname is localhost or resolves to a private address.";
      return;
    }
    if (!shouldImportSharedMovie(state.movies, movie)) {
      els.importStatus.textContent = `A movie named ${movie.videoName} already exists.`;
      return;
    }
    const saved = importSharedMovie(movie);
    if (!saved) {
      els.importStatus.textContent = "No movie configuration was imported.";
      return;
    }
    state.emceePoll.importedShares = rememberImportedShare(state.emceePoll.importedShares, {
      videoName: saved.videoName,
    });
    persistState();
    renderMovieSelect();
    els.importStatus.textContent = `Imported ${saved.videoName}. Choose it to load it.`;
  } finally {
    els.importConfirm.disabled = false;
  }
}

/**
 * Add a parsed share as a new movie. An existing movie with the same
 * video name is left unchanged. Returns the saved movie, or null when
 * the share was not imported.
 */
function importSharedMovie(movie) {
  const imported = {
    ...movie,
    postHashtags: sanitizePostHashtags(movie.postHashtags),
    followedHashtag: sanitizeFollowedHashtag(movie.followedHashtag),
  };
  if (imported.startAt) imported.timeZone = localTimeZone();
  const result = addImportedMovie(state.movies, imported);
  if (!result.saved) return null;
  state.movies = result.movies;
  return result.saved;
}

function statusHasShareTag(status) {
  const tags = status.tags || [];
  if (tags.some((tag) => String(tag.name || "").toLowerCase() === SHARE_HASHTAG)) return true;
  const warning = String(status.spoilerText || "").toLowerCase();
  const body = truncateSharePost(htmlToPlainText(status.content)).toLowerCase();
  return warning.includes(`#${SHARE_HASHTAG}`) || body.includes(`#${SHARE_HASHTAG}`);
}

function closeEmceePoll() {
  els.emceeOverlay.classList.add("hidden");
  state.emceeCandidates = [];
  els.pollEmceesBtn.focus();
}

function renderEmceeCandidates(candidates) {
  els.emceeResults.replaceChildren();
  state.emceeCandidates = candidates;
  for (const [index, candidate] of candidates.entries()) {
    const label = document.createElement("label");
    label.className = "emcee-choice";
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.dataset.index = String(index);
    checkbox.checked = candidate.canImport;
    checkbox.disabled = !candidate.canImport;
    const text = document.createElement("span");
    text.textContent = candidate.movie.videoName;
    const detail = document.createElement("small");
    const source = candidate.canImport
      ? `From ${candidate.sourceLabel}`
      : `From ${candidate.sourceLabel}. Already saved.`;
    detail.textContent = [source, ...formatImportDetails(candidate.movie)].join("\n");
    text.append(detail);
    label.append(checkbox, text);
    els.emceeResults.append(label);
  }
  els.emceeImport.disabled = !candidates.some((candidate) => candidate.canImport);
}

/**
 * Walk one emcee's #monsterodeon posts.
 * New polls start at the newest post and stop at the saved newest id.
 * If older history is unfinished, the walk continues from the saved oldest id.
 * One emcee never fetches more than 80 posts in a poll, and never more than
 * 80 older posts in total.
 */
async function collectEmceeShareStatuses(config, accountId, cursor) {
  const statuses = [];
  let historyComplete = Boolean(cursor?.historyComplete);
  let fetchedCount = Math.max(0, Number(cursor?.fetchedCount) || 0);
  let fetchedThisPoll = 0;

  const walkOlder = async (startMaxId, stopAtId, { countHistory } = {}) => {
    let maxId = startMaxId;
    while (remainingPollPosts(fetchedThisPoll) > 0) {
      const historyBudget = countHistory ? remainingHistoryPosts({ fetchedCount, historyComplete }) : EMCEE_POLL_MAX_POSTS;
      const limit = Math.min(
        EMCEE_POLL_PAGE_SIZE,
        remainingPollPosts(fetchedThisPoll),
        historyBudget,
      );
      if (limit <= 0) {
        if (countHistory && remainingHistoryPosts({ fetchedCount, historyComplete }) <= 0) {
          historyComplete = true;
        }
        return !stopAtId;
      }
      const page = await fetchAccountStatuses(config, accountId, {
        tagged: SHARE_HASHTAG,
        maxId,
        limit,
      });
      const batch = page.slice(0, limit);
      fetchedThisPoll += batch.length;
      if (countHistory) fetchedCount += batch.length;
      if (!batch.length) {
        if (!stopAtId) historyComplete = true;
        return true;
      }
      for (const status of batch) {
        if (stopAtId && compareStatusIds(status.id, stopAtId) <= 0) {
          return true;
        }
        statuses.push(status);
      }
      maxId = batch[batch.length - 1].id;
      if (page.length < limit) {
        if (!stopAtId) historyComplete = true;
        return true;
      }
    }
    if (countHistory && fetchedCount >= EMCEE_POLL_MAX_POSTS) historyComplete = true;
    return false;
  };

  if (cursor?.newestId) {
    const reachedKnown = await walkOlder(undefined, cursor.newestId);
    if (!reachedKnown) {
      return {
        statuses,
        historyComplete: cursor.historyComplete,
        fetchedCount: cursor.fetchedCount,
        newestComplete: false,
      };
    }
    if (!historyComplete && cursor.oldestId && remainingHistoryPosts({ fetchedCount, historyComplete }) > 0) {
      historyComplete = false;
      await walkOlder(cursor.oldestId, undefined, { countHistory: true });
    }
  } else {
    await walkOlder(undefined, undefined, { countHistory: true });
  }

  if (fetchedCount >= EMCEE_POLL_MAX_POSTS) historyComplete = true;
  return { statuses, historyComplete, fetchedCount, newestComplete: true };
}

/**
 * Scan each emcee's #monsterodeon posts for movie shares.
 * The popup lists what was found so the user can choose what to import.
 */
async function pollEmcees() {
  if (state.pollingEmcees) return;
  const draft = readConfigSection(els.userConfigForm);
  const emcees = parseEmceeList(draft.emcees);
  els.emceeOverlay.classList.remove("hidden");
  els.emceeResults.replaceChildren();
  els.emceeImport.disabled = true;
  state.emceeCandidates = [];

  if (!hasMastodonConfig(draft)) {
    els.emceePollStatus.textContent = "Save a Mastodon server and access token before polling emcees.";
    return;
  }
  if (!emcees.length) {
    els.emceePollStatus.textContent = "Add at least one emcee account before polling.";
    return;
  }

  state.pollingEmcees = true;
  els.emceePollStatus.textContent = "Scanning emcee feeds...";
  els.pollEmceesBtn.disabled = true;
  try {
    for (const acct of emcees) {
      const account = await lookupAccount(draft, acct);
      const key = normalizeEmceeKey(account.acct || acct);
      const cursor = state.emceePoll.cursors[key] || {};
      const { statuses, historyComplete, fetchedCount, newestComplete } = await collectEmceeShareStatuses(draft, account.id, cursor);
      for (const status of statuses) {
        const source = status.reblog || status;
        if (!statusHasShareTag(source)) continue;
        const movie = parseImportedShareText(source.content);
        if (!movie) continue;
        if (!movieHasNameAndUrl(movie)) continue;
        if (!(await importedMovieHostIsPublic(movie))) continue;
        const alreadyImported = hasImportedShare(state.emceePoll.importedShares, {
          statusId: source.id,
          videoName: movie.videoName,
        });
        if (alreadyImported && shouldImportSharedMovie(state.movies, movie)) continue;
        state.emceePoll.pendingShares = upsertPendingShare(state.emceePoll.pendingShares, {
          movie,
          statusId: String(source.id || ""),
          sourceLabel: formatShareSourceLabel(
            source.account,
            status.reblog ? account : null,
          ),
        });
      }
      if (newestComplete) {
        state.emceePoll.cursors[key] = updateEmceeCursor(cursor, statuses, { historyComplete, fetchedCount });
      } else {
        state.emceePoll.cursors[key] = updateEmceeCursor(cursor, [], {
          historyComplete: cursor.historyComplete,
          fetchedCount: cursor.fetchedCount,
        });
      }
    }
    persistState();
    const candidates = state.emceePoll.pendingShares.map((candidate) => ({
      ...candidate,
      canImport: shouldImportSharedMovie(state.movies, candidate.movie),
    }));
    renderEmceeCandidates(candidates);
    els.emceePollStatus.textContent = candidates.length
      ? "Select the movie configurations to import."
      : "No #monsterodeon movie shares were found.";
  } catch (error) {
    els.emceePollStatus.textContent = error.message || "Could not scan the emcee feeds.";
  } finally {
    state.pollingEmcees = false;
    els.pollEmceesBtn.disabled = false;
  }
}

async function importSelectedEmceeMovies() {
  const selected = [...els.emceeResults.querySelectorAll("input[type=checkbox]:checked")];
  let imported = 0;
  for (const checkbox of selected) {
    const candidate = state.emceeCandidates[Number(checkbox.dataset.index)];
    if (candidate && !(await importedMovieHostIsPublic(candidate.movie))) continue;
    const saved = candidate ? importSharedMovie(candidate.movie) : null;
    if (!saved) continue;
    imported += 1;
    state.emceePoll.importedShares = rememberImportedShare(state.emceePoll.importedShares, {
      statusId: candidate.statusId,
      videoName: candidate.movie.videoName,
    });
    state.emceePoll.pendingShares = removePendingShare(state.emceePoll.pendingShares, {
      statusId: candidate.statusId,
      videoName: candidate.movie.videoName,
    });
  }
  if (imported) {
    persistState();
    renderMovieSelect();
  }
  els.emceePollStatus.textContent = imported
    ? `Imported ${imported} movie configuration${imported === 1 ? "" : "s"}. Choose one to load it.`
    : "No movie configurations were imported.";
  els.emceeImport.disabled = true;
  for (const checkbox of els.emceeResults.querySelectorAll("input[type=checkbox]")) {
    checkbox.disabled = true;
  }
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
  els.composeCount.textContent = `${els.composeText.value.length} / ${state.maxChars}`;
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
  // Put the default tags in the box so the user can edit or remove them.
  els.composeText.value = appendHashtags("", state.config.postHashtags);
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
 * Copy the current frame, scale it down to the chosen screenshot width,
 * and open the text-plus-image composer. Playback is left running.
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

  const output = screenshotOutputSize(source.width, source.height, state.config.screenshotSize);
  const canvas = document.createElement("canvas");
  canvas.width = output.width;
  canvas.height = output.height;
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
  const text = els.composeText.value.trim();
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
    if (event.key === "Escape" && importOpen()) {
      event.preventDefault();
      closeImport();
      return;
    }
    if (event.key === "Escape" && emceeOpen()) {
      event.preventDefault();
      closeEmceePoll();
      return;
    }
    if (event.key === "Escape" && deleteAllOpen()) {
      event.preventDefault();
      closeDeleteAll();
      return;
    }
    if (helpOpen() || shareOpen() || importOpen() || emceeOpen() || deleteAllOpen() || setupOpen()) return;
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
      state.player.skip(event.shiftKey ? -30 : -1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      state.player.skip(event.shiftKey ? 30 : 1);
    } else if (event.key === ",") {
      event.preventDefault();
      state.player.skip(-30);
    } else if (event.key === ".") {
      event.preventDefault();
      state.player.skip(30);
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

els.playBtn.addEventListener("click", togglePlay);
els.captureBtn.addEventListener("click", captureFrame);
els.resyncBtn.addEventListener("click", resync);
els.postBtn.addEventListener("click", () => {
  if (!overlayOpen()) openCompose("text");
});
for (const field of [els.scheduleDate, els.scheduleTime, els.scheduleZone]) {
  field.addEventListener("input", () => {
    if (field === els.scheduleTime && els.scheduleTime.classList.contains("invalid-time")) {
      updateScheduleTimeValidity();
    }
    updateScheduleZoneNote();
  });
  field.addEventListener("change", () => {
    if (field === els.scheduleTime) {
      canonicalizeScheduleTime();
      updateScheduleTimeValidity();
    }
    updateScheduleZoneNote();
  });
}
els.scheduleTime.addEventListener("blur", () => {
  canonicalizeScheduleTime();
  updateScheduleTimeValidity();
  updateScheduleZoneNote();
});
for (const field of [
  els.movieConfigForm.elements.postHashtags,
  els.movieConfigForm.elements.followedHashtag,
]) {
  field.addEventListener("change", () => sanitizeTagField(field));
  field.addEventListener("blur", () => sanitizeTagField(field));
}
els.scheduleBtn.addEventListener("click", toggleSchedule);
els.clickToStart.addEventListener("click", async () => {
  els.autoplayOverlay.classList.add("hidden");
  try {
    await els.video.play();
  } catch (error) {
    showPlayFailure(error);
  }
});
els.fullscreenBtn.addEventListener("click", async () => {
  if (document.fullscreenElement) await document.exitFullscreen();
  else await els.shell.requestFullscreen();
});
document.querySelectorAll("[data-skip]").forEach((button) => {
  button.addEventListener("click", () => state.player.skip(Number(button.dataset.skip)));
});
bindHelpTips();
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
    stopLiveSchedule();
    setSectionStatus(els.movieConfigStatus, "New movie. Save to add it.");
    return;
  }
  await activateMovie(movieId);
  setSectionStatus(els.movieConfigStatus, `Restored ${movieLabel(state.movies.find((movie) => movie.id === movieId))}.`, "ok");
});

els.movieDeleteAll.addEventListener("click", openDeleteAll);
els.deleteAllCancel.addEventListener("click", closeDeleteAll);
els.deleteAllConfirm.addEventListener("click", () => {
  deleteAllMovies();
});
els.deleteAllOverlay.addEventListener("click", (event) => {
  if (event.target === els.deleteAllOverlay) closeDeleteAll();
});

els.movieDelete.addEventListener("click", async () => {
  if (!state.activeMovieId) return;
  const removed = state.movies.find((movie) => movie.id === state.activeMovieId);
  state.armedMovieIds.delete(state.activeMovieId);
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
  const missing = missingMovieFieldsMessage(draft, "saving");
  if (missing) {
    setSectionStatus(els.movieConfigStatus, missing, "err");
    return;
  }
  const name = draft.videoName.trim();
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

els.userConfigForm.elements.jpegQuality.addEventListener("input", updateJpegQualityLabel);
els.userConfigForm.elements.screenshotSize.addEventListener("change", updateJpegQualityLabel);

els.userConfigForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  state.config = readConfigSection(els.userConfigForm);
  persistState();
  setSectionStatus(els.userConfigStatus, "Saved.", "ok");
  fillConfigForm(els.userConfigForm);
  await initPlayer();
});

els.movieShare.addEventListener("click", openShare);
els.movieImport.addEventListener("click", openImport);
els.importConfirm.addEventListener("click", importPastedMovie);
els.importClose.addEventListener("click", closeImport);
els.importOverlay.addEventListener("click", (event) => {
  if (event.target === els.importOverlay) closeImport();
});
els.shareClose.addEventListener("click", closeShare);
els.shareOverlay.addEventListener("click", (event) => {
  if (event.target === els.shareOverlay) closeShare();
});
els.shareCopy.addEventListener("click", async () => {
  if (!shareBodyReady(els.shareText.value)) {
    els.shareStatus.textContent = "The share needs a video name and a video URL.";
    return;
  }
  try {
    await navigator.clipboard.writeText(shareCopyText());
    els.shareStatus.textContent = "Copied.";
  } catch {
    els.shareText.select();
    els.shareStatus.textContent = "Copy failed. Select the text and copy it manually.";
  }
});
els.shareWarning.addEventListener("input", updateShareCount);
els.shareText.addEventListener("input", updateShareCount);
els.sharePublish.addEventListener("click", async () => {
  if (!hasMastodonConfig(state.config)) {
    els.shareStatus.textContent = "Save Mastodon server and access token before posting.";
    return;
  }
  const text = els.shareText.value.trim();
  const spoilerText = els.shareWarning.value.trim();
  const length = spoilerText.length + text.length;
  if (!text) {
    els.shareStatus.textContent = "Enter the movie configuration before posting.";
    return;
  }
  if (!shareBodyReady(text)) {
    els.shareStatus.textContent = "The share needs a video name and a video URL.";
    return;
  }
  if (length > state.maxChars) {
    els.shareStatus.textContent = `Share is ${length} characters; limit is ${state.maxChars}.`;
    return;
  }
  els.sharePublish.disabled = true;
  els.shareStatus.textContent = "Posting...";
  try {
    const status = await publishStatus(state.config, {
      text,
      visibility: readConfigSection(els.movieConfigForm).visibility,
      sensitive: false,
      spoilerText,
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

els.pollEmceesBtn.addEventListener("click", pollEmcees);
els.emceeImport.addEventListener("click", importSelectedEmceeMovies);
els.emceeClose.addEventListener("click", closeEmceePoll);
els.emceeOverlay.addEventListener("click", (event) => {
  if (event.target === els.emceeOverlay) closeEmceePoll();
});

els.setupSkip.addEventListener("click", skipSetup);
els.setupStart.addEventListener("click", startSetupWizard);
els.setupInstanceForm.addEventListener("submit", advanceSetupInstance);
els.setupTokenBack.addEventListener("click", backToSetupInstance);
els.setupTokenForm.addEventListener("submit", advanceSetupToken);
els.setupEmceesBack.addEventListener("click", backToSetupToken);
els.setupEmceesForm.addEventListener("submit", finishSetupWizard);

els.userTestConnection.addEventListener("click", async () => {
  const draft = readConfigSection(els.userConfigForm);
  try {
    const { account } = await verifyConnection(draft);
    setSectionStatus(els.userConfigStatus, `Connected as @${account.acct}`, "ok");
  } catch (error) {
    setSectionStatus(els.userConfigStatus, error.message || "Connection failed.", "err");
  }
});

/** Keep a help tooltip inside the viewport and above the scrolling config page. */
function placeHelpTip(tip) {
  const text = tip.querySelector(".help-tip-text");
  const anchor = tip.querySelector(".help-btn") || tip.querySelector("button") || tip;
  if (!text || !anchor) return;
  text.style.display = "block";
  const rect = anchor.getBoundingClientRect();
  const width = text.offsetWidth;
  const height = text.offsetHeight;
  const left = Math.min(Math.max(8, rect.left), window.innerWidth - width - 8);
  const below = rect.bottom + 6;
  const top = below + height > window.innerHeight - 8 ? rect.top - height - 6 : below;
  text.style.left = `${left}px`;
  text.style.top = `${Math.max(8, top)}px`;
  text.style.display = "";
}

function bindHelpTips() {
  for (const tip of document.querySelectorAll(".help-tip")) {
    const place = () => placeHelpTip(tip);
    tip.addEventListener("mouseenter", place);
    tip.addEventListener("focusin", place);
  }
  const replaceOpenTip = () => {
    const open = document.querySelector(".help-tip:hover, .help-tip:has(:focus-visible)");
    if (open) placeHelpTip(open);
  };
  els.configView.addEventListener("scroll", replaceOpenTip);
  window.addEventListener("resize", replaceOpenTip);
}

window.addEventListener("hashchange", () => {
  if (location.hash === "#/reset") {
    resetToNewUser();
    return;
  }
  showView();
});
if (!resetting) {
  bindDivider();
  bindHotkeys();
  fillTimeZoneSelect();
  fillAllConfigForms();
  updateScheduleButton();
  showView();
  if (!state.setupComplete) openSetup();
  els.videoPane.tabIndex = -1;
  initPlayer().then(() => restoreArmedSchedule());
  setInterval(updateReadout, 250);
}
